import mongoose from "mongoose";
import { createHash } from "node:crypto";

import ScoutProfile from "../models/ScoutProfile.js";
import Event from "../models/Event.js";
import ScoreEntry from "../models/ScoreEntry.js";
import OfflineReceipt from "../models/OfflineReceipt.js";
import AdminActivity from "../models/AdminActivity.js";

const categories = [
  "Sports",
  "Scouting",
  "Achievement"
];

const validId = id =>
  typeof id === "string" &&
  mongoose.isValidObjectId(id);

const validOperationId = id =>
  typeof id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

function numberOrNull(value) {
  if (
    value === "" ||
    value === null ||
    value === undefined
  ) {
    return null;
  }

  return Number(value);
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// ========================================
// DOWNLOAD REFERENCE DATA
// ========================================

export async function referenceData(req, res, next) {
  try {
    const [schools, events] = await Promise.all([
      ScoutProfile.find()
        .select("_id schoolName district")
        .sort({ schoolName: 1 })
        .lean(),

      Event.find()
        .select(
          "_id name category scoringMode positionPoints isActive"
        )
        .sort({ name: 1 })
        .lean()
    ]);

    res.set("Cache-Control", "no-store");

    res.json({
      schools,
      events,
      downloadedAt: new Date().toISOString()
    });

  } catch (error) {
    next(error);
  }
}

// ========================================
// VALIDATE OFFLINE SCORE
// ========================================

function normalizeScore(body) {
  const {
    school,
    event,
    category,
    title
  } = body;

  if (!validId(school)) {
    throw httpError(400, "Invalid school.");
  }

  if (event && !validId(event)) {
    throw httpError(400, "Invalid event.");
  }

  if (!categories.includes(category)) {
    throw httpError(400, "Invalid category.");
  }

  if (
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > 160
  ) {
    throw httpError(400, "Invalid score title.");
  }

  const marks = numberOrNull(body.marks);
  const maxMarks = numberOrNull(body.maxMarks);
  const position = numberOrNull(body.position);
  const points = Number(body.points);

  if (
    !Number.isFinite(points) ||
    Math.abs(points) > 100000
  ) {
    throw httpError(400, "Invalid points.");
  }

  if (
    marks !== null &&
    (!Number.isFinite(marks) || marks < 0)
  ) {
    throw httpError(400, "Invalid marks.");
  }

  if (
    maxMarks !== null &&
    (!Number.isFinite(maxMarks) || maxMarks <= 0)
  ) {
    throw httpError(400, "Invalid maximum marks.");
  }

  if (
    marks !== null &&
    maxMarks !== null &&
    marks > maxMarks
  ) {
    throw httpError(
      400,
      "Marks cannot exceed maximum marks."
    );
  }

  if (
    position !== null &&
    (!Number.isInteger(position) || position < 1)
  ) {
    throw httpError(400, "Invalid position.");
  }

  return {
    school,
    event: event || null,
    category,
    title: title.trim(),
    marks,
    maxMarks,
    position,
    points,
    description:
      typeof body.description === "string"
        ? body.description.trim()
        : "",

    evidenceUrl:
      typeof body.evidenceUrl === "string"
        ? body.evidenceUrl.trim()
        : ""
  };
}

// ========================================
// SYNCHRONISE OFFLINE SCORE
// ========================================

export async function syncScore(req, res, next) {
  let session;

  try {
    const {
      operationId,
      payload
    } = req.body || {};

    if (!validOperationId(operationId)) {
      return res.status(400).json({
        message: "Invalid operation ID."
      });
    }

    if (!payload || typeof payload !== "object") {
      return res.status(400).json({
        message: "Score payload required."
      });
    }

    const normalized = normalizeScore(payload);

    const owner = req.user._id;

    const payloadHash = createHash("sha256")
      .update(JSON.stringify(normalized))
      .digest("hex");

    const receiptFilter = {
      owner,
      operationId
    };

    let result;

    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const existing = await OfflineReceipt
        .findOne(receiptFilter)
        .session(session);

      // Already synchronised
      if (existing) {
        if (existing.payloadHash !== payloadHash) {
          throw httpError(
            409,
            "Operation ID was reused with different score data."
          );
        }

        result = {
          success: true,
          duplicate: true,
          operationId,
          scoreId: existing.score
        };

        return;
      }

      // Verify school
      const school = await ScoutProfile
        .findById(normalized.school)
        .session(session);

      if (!school) {
        throw httpError(
          404,
          "Selected school no longer exists."
        );
      }

      // Verify event
      let event = null;

      if (normalized.event) {
        event = await Event
          .findById(normalized.event)
          .session(session);

        if (!event) {
          throw httpError(
            404,
            "Selected event no longer exists."
          );
        }
      }

      let points = normalized.points;

      // Calculate official position points
      if (
        event &&
        normalized.position !== null &&
        ["position", "both"].includes(
          event.scoringMode
        )
      ) {
        const positionPoints =
          event.positionPoints instanceof Map
            ? Object.fromEntries(
                event.positionPoints
              )
            : event.positionPoints || {};

        const configured =
          positionPoints[
            String(normalized.position)
          ];

        if (configured !== undefined) {
          points = Number(configured);
        }
      }

      if (
        !Number.isFinite(points) ||
        Math.abs(points) > 100000
      ) {
        throw httpError(
          400,
          "Calculated points are invalid."
        );
      }

      // Save official score
      const [score] = await ScoreEntry.create(
        [
          {
            ...normalized,
            points,
            awardedBy: owner
          }
        ],
        { session }
      );

      // Save permanent synchronisation receipt
      await OfflineReceipt.create(
        [
          {
            owner,
            operationId,
            score: score._id,
            payloadHash
          }
        ],
        { session }
      );

      // Save administrator activity
      await AdminActivity.create(
        [
          {
            admin: owner,
            action: "Synchronised offline score",
            entityType: "Score",
            entityId: String(score._id),
            details:
              `${normalized.title}: ${points} points`
          }
        ],
        { session }
      );

      result = {
        success: true,
        duplicate: false,
        operationId,
        scoreId: score._id,
        points
      };
    });

    return res
      .status(result.duplicate ? 200 : 201)
      .json(result);

  } catch (error) {
    // Concurrent duplicate submissions are safe.
    // The client can retry using the same ID.
    if (error.code === 11000) {
      return res.status(503).json({
        message:
          "Operation is being processed. Retry using the same operation ID."
      });
    }

    next(error);

  } finally {
    if (session) {
      await session.endSession();
    }
  }
}