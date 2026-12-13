import express from "express";
import mongoose from "mongoose";
import { createHash } from "node:crypto";

import QRPass from "../models/QRPass.js";
import HikeCheckpoint from "../models/HikeCheckpoint.js";
import HikeScan from "../models/HikeScan.js";

import {
  protect,
  adminOnly,
  allowAdminTypes,
  mainAdminOnly
} from "../middleware/auth.js";

const router = express.Router();

router.use(
  protect,
  adminOnly,
  allowAdminTypes("checkpoint")
);

const asyncRoute = handler => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);

// GET ALL CHECKPOINTS
router.get(
  "/checkpoints",
  asyncRoute(async (req, res) => {
    const checkpoints = await HikeCheckpoint
      .find()
      .sort({ order: 1, name: 1 });

    res.json({ checkpoints });
  })
);

// CREATE CHECKPOINT — MAIN ADMIN ONLY
router.post(
  "/checkpoints",
  mainAdminOnly,
  asyncRoute(async (req, res) => {
    const {
      name,
      code,
      kind = "checkpoint",
      location = "",
      order = 1
    } = req.body;

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.trim().length > 100 ||
      !["start", "checkpoint", "finish"].includes(kind)
    ) {
      return res.status(400).json({
        message: "Invalid checkpoint details."
      });
    }

    const sortOrder = Number(order);

    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      return res.status(400).json({
        message: "Invalid checkpoint order."
      });
    }

    const checkpointCode =
      kind === "start"
        ? "START"
        : kind === "finish"
          ? "FINISH"
          : String(code || "").trim().toUpperCase();

    if (
      !/^[A-Z0-9-]{1,30}$/.test(checkpointCode) ||
      (
        kind === "checkpoint" &&
        ["START", "FINISH"].includes(checkpointCode)
      )
    ) {
      return res.status(400).json({
        message: "Invalid checkpoint code."
      });
    }

    try {
      const checkpoint = await HikeCheckpoint.create({
        name: name.trim(),
        code: checkpointCode,
        kind,
        location,
        order: sortOrder,
        createdBy: req.user._id
      });

      res.status(201).json({
        success: true,
        checkpoint
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({
          message: "This checkpoint already exists."
        });
      }

      throw error;
    }
  })
);

// Download only token fingerprints, never printable tokens.
router.get("/reference", asyncRoute(async (req, res) => {
  const [checkpoints, passes] = await Promise.all([
    HikeCheckpoint.find({ isActive: true }).sort({ order: 1 }).lean(),
    QRPass.find({ isActive: true }).select("school token").populate("school", "schoolName district").lean()
  ]);
  res.set("Cache-Control", "no-store");
  res.json({ checkpoints, passes: passes.filter(p => p.school).map(p => ({
    hash: createHash("sha256").update(p.token).digest("hex"),
    school: p.school
  })), downloadedAt: new Date().toISOString() });
}));

// SCAN A SCHOOL QR PASS
router.post(
  "/scan",
  asyncRoute(async (req, res) => {
    const {
      token,
      checkpointId,
      direction, operationId, capturedAt, owner
    } = req.body;
    const deviceTime = capturedAt !== undefined;
    const timestamp = deviceTime ? new Date(capturedAt) : new Date();
    if (deviceTime && (typeof capturedAt !== "string" || !Number.isFinite(timestamp.getTime()) || timestamp.getTime() > Date.now() + 120000 || timestamp.getTime() < Date.now() - 7 * 86400000 || typeof operationId !== "string" || !/^[0-9a-f-]{36}$/i.test(operationId) || String(owner) !== String(req.user._id))) {
      return res.status(400).json({ message: "Invalid queued scan or device time. Administrator review required." });
    }

    if (
      typeof token !== "string" ||
      !/^GLGMCT:[0-9a-f]{64}$/.test(token.trim()) ||
      !mongoose.isValidObjectId(checkpointId) ||
      !["arrival", "departure"].includes(direction)
    ) {
      return res.status(400).json({
        message: "Invalid scan information."
      });
    }

    // Retry a confirmed operation even if its printed pass was later revoked.
    if (deviceTime) {
      const receipt = await HikeScan.findOne({ scannedBy: req.user._id, operationId }).select("+tokenHash").populate("school", "schoolName district").populate("checkpoint", "name");
      if (receipt) {
        if (String(receipt.checkpoint?._id) !== String(checkpointId) || receipt.direction !== direction || receipt.scannedAt.getTime() !== timestamp.getTime() || receipt.tokenHash !== createHash("sha256").update(token.trim()).digest("hex")) return res.status(409).json({ message: "Operation ID conflict." });
        return res.json({ success: true, duplicate: true, operationId, school: receipt.school, checkpoint: receipt.checkpoint?.name, direction, scannedAt: receipt.scannedAt, timeSource: receipt.timeSource });
      }
    }
    const [pass, checkpoint] = await Promise.all([
      QRPass.findOne({
        token: token.trim(),
        isActive: true
      }).populate("school", "schoolName district"),

      HikeCheckpoint.findOne({
        _id: checkpointId,
        isActive: true
      })
    ]);

    if (!pass || !pass.school) {
      return res.status(404).json({
        message: "Invalid or revoked school QR pass."
      });
    }

    if (!checkpoint) {
      return res.status(404).json({
        message: "Checkpoint unavailable."
      });
    }

    if (
      (checkpoint.kind === "start" && direction !== "departure") ||
      (checkpoint.kind === "finish" && direction !== "arrival")
    ) {
      return res.status(400).json({
        message: "Incorrect scan direction."
      });
    }

    const schoolId = pass.school._id;

    const scanQuery = {
      school: schoolId,
      checkpoint: checkpoint._id,
      direction
    };

    const sendResult = (scan, duplicate = false) =>
      res.status(duplicate ? 200 : 201).json({
        success: true,
        duplicate,
        school: pass.school,
        checkpoint: checkpoint.name,
        direction,
        scannedAt: scan.scannedAt,
        timeSource: scan.timeSource,
        operationId,
        message: duplicate
          ? "Already recorded."
          : "Scan recorded successfully."
      });

    // Return the original timestamp for duplicate scans.
    const existing = await HikeScan.findOne(scanQuery);

    if (existing) {
      return sendResult(existing, true);
    }

    const [startPoint, finishPoint] = await Promise.all([
      HikeCheckpoint.findOne({ code: "START" }),
      HikeCheckpoint.findOne({ code: "FINISH" })
    ]);

    // A school must start before using other checkpoints.
    if (checkpoint.kind !== "start") {
      const started = startPoint && await HikeScan.findOne({
        school: schoolId,
        checkpoint: startPoint._id,
        direction: "departure"
      });

      if (!started) {
        return res.status(409).json({
          code: "WAIT_FOR_START", message: "This school has not started the hike."
        });
      }
      if (timestamp < started.scannedAt) return res.status(422).json({ message: "Scan time precedes the start; review the device clock." });
    }

    // Block new checkpoint records after finishing.
    const finished = finishPoint && await HikeScan.findOne({
      school: schoolId,
      checkpoint: finishPoint._id,
      direction: "arrival"
    });

    if (finished && (!deviceTime || timestamp > finished.scannedAt)) {
      return res.status(409).json({
        message: "This school has already finished."
      });
    }

    // Require arrival before departure.
    if (
      checkpoint.kind === "checkpoint" &&
      direction === "departure"
    ) {
      const arrived = await HikeScan.findOne({
        school: schoolId,
        checkpoint: checkpoint._id,
        direction: "arrival"
      });

      if (!arrived) {
        return res.status(409).json({
          code: "WAIT_FOR_ARRIVAL", message: "Record arrival before departure."
        });
      }
      if (timestamp < arrived.scannedAt) return res.status(422).json({ message: "Departure precedes arrival; review the device clock." });
    }
    if (checkpoint.kind === "finish" && await HikeScan.exists({ school: schoolId, scannedAt: { $gt: timestamp } })) return res.status(422).json({ message: "Finish precedes an existing scan; review the device clock." });

    try {
      const scan = await HikeScan.create({
        ...scanQuery,
        scannedBy: req.user._id,
        scannedAt: timestamp,
        timeSource: deviceTime ? "device" : "server",
        receivedAt: new Date(),
        ...(deviceTime ? { operationId, tokenHash: createHash("sha256").update(token.trim()).digest("hex") } : {})
      });

      sendResult(scan);
    } catch (error) {
      // Handles simultaneous duplicate scan requests.
      if (error.code === 11000) {
        const previous = await HikeScan.findOne(scanQuery);

        if (previous) {
          return sendResult(previous, true);
        }
      }

      throw error;
    }
  })
);

// SCHOOL TRACKING
router.get(
  "/tracking",
  asyncRoute(async (req, res) => {
    const [passes, scans, checkpoints] = await Promise.all([
      QRPass.find()
        .select("school isActive")
        .populate("school", "schoolName district")
        .lean(),

      HikeScan.find()
        .populate("checkpoint", "name code kind")
        .sort({ scannedAt: 1 })
        .lean(),

      HikeCheckpoint.find().lean()
    ]);

    const checkpointCount = checkpoints.filter(
      point =>
        point.kind === "checkpoint" &&
        point.isActive
    ).length;

    const recordsBySchool = new Map();

    for (const scan of scans) {
      const id = String(scan.school);

      if (!recordsBySchool.has(id)) {
        recordsBySchool.set(id, []);
      }

      recordsBySchool.get(id).push(scan);
    }

    const tracking = passes
      .filter(pass => pass.school)
      .map(pass => {
        const records = recordsBySchool.get(
          String(pass.school._id)
        ) || [];

        const start = records.find(
          record =>
            record.checkpoint?.kind === "start" &&
            record.direction === "departure"
        );

        const finish = records.find(
          record =>
            record.checkpoint?.kind === "finish" &&
            record.direction === "arrival"
        );

        const completed = new Set(
          records
            .filter(record =>
              record.checkpoint?.kind === "checkpoint" &&
              record.direction === "departure"
            )
            .map(record => String(record.checkpoint._id))
        ).size;

        return {
          schoolId: pass.school._id,
          schoolName: pass.school.schoolName,
          district: pass.school.district,
          passActive: pass.isActive,

          status: finish
            ? "Finished"
            : start
              ? "On trail"
              : "Not started",

          startedAt: start?.scannedAt || null,
          finishedAt: finish?.scannedAt || null,

          elapsedSeconds: start
            ? Math.floor(
                (
                  (finish
                    ? new Date(finish.scannedAt).getTime()
                    : Date.now()
                  ) -
                  new Date(start.scannedAt).getTime()
                ) / 1000
              )
            : null,

          needsTimeReview: records.some(record => record.timeSource === "device"),
          completedCheckpoints: completed,
          totalCheckpoints: checkpointCount,

          lastScan: records.at(-1) || null,
          records
        };
      });

    res.json({ tracking });
  })
);

export default router;