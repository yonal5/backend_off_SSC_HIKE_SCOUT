import mongoose from "mongoose";
import { randomBytes } from "node:crypto";

import QRPass from "../models/QRPass.js";
import ScoutProfile from "../models/ScoutProfile.js";
import Participant from "../models/Participant.js";

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

const generateToken = () =>
  `GLGMCT:${randomBytes(32).toString("hex")}`;

async function checkEligibility(schoolId) {
  const participants = await Participant.find({
    school: schoolId
  }).select("reviewStatus");

  return (
    participants.length === 8 &&
    participants.every(
      person => person.reviewStatus === "Approved"
    )
  );
}

// LIST SCHOOLS AND QR PASSES

export const listQRPasses = asyncHandler(
  async (req, res) => {
    const [schools, passes, participants] =
      await Promise.all([
        ScoutProfile.find()
          .select("_id schoolName district scoutGroup")
          .sort({ schoolName: 1 })
          .lean(),

        QRPass.find().lean(),

        Participant.find()
          .select("school reviewStatus")
          .lean()
      ]);

    const passMap = new Map(
      passes.map(pass => [
        String(pass.school),
        pass
      ])
    );

    const participantMap = new Map();

    for (const person of participants) {
      const id = String(person.school);

      if (!participantMap.has(id)) {
        participantMap.set(id, []);
      }

      participantMap.get(id).push(person);
    }

    const results = schools.map(school => {
      const id = String(school._id);

      const scouts =
        participantMap.get(id) || [];

      const approved = scouts.filter(
        scout => scout.reviewStatus === "Approved"
      ).length;

      return {
        ...school,

        participantCount: scouts.length,

        approvedCount: approved,

        eligible:
          scouts.length === 8 &&
          approved === 8,

        pass: passMap.get(id) || null
      };
    });

    res.set("Cache-Control", "no-store");

    res.json({
      schools: results
    });
  }
);

// ISSUE ONE SCHOOL PASS

export const issueQRPass = asyncHandler(
  async (req, res) => {
    const { schoolId } = req.params;

    if (!mongoose.isValidObjectId(schoolId)) {
      return res.status(400).json({
        message: "Invalid school ID."
      });
    }

    const school =
      await ScoutProfile.findById(schoolId);

    if (!school) {
      return res.status(404).json({
        message: "School not found."
      });
    }

    if (!(await checkEligibility(schoolId))) {
      return res.status(400).json({
        message:
          "The school must have exactly 8 approved scouts."
      });
    }

    const existing = await QRPass.findOne({
      school: schoolId
    });

    if (existing?.isActive) {
      return res.json({
        message: "School already has an active QR pass.",
        pass: existing
      });
    }

    let pass;
    try {
      pass = await QRPass.findOneAndUpdate(
        { school: schoolId, isActive: false },
        { $set: { token: generateToken(), isActive: true, issuedBy: req.user._id, issuedAt: new Date(), revokedAt: null } },
        { new: true, runValidators: true }
      );
      if (!pass) pass = await QRPass.create({ school: schoolId, token: generateToken(), issuedBy: req.user._id });
    } catch (error) {
      if (error.code !== 11000) throw error;
      pass = await QRPass.findOne({ school: schoolId, isActive: true });
      if (!pass) return res.status(409).json({ message: "Pass changed concurrently. Refresh and retry." });
      return res.json({ message: "School already has an active QR pass.", pass });
    }

    res.status(201).json({
      message: "QR pass issued successfully.",
      pass
    });
  }
);

// REVOKE A SCHOOL PASS

export const revokeQRPass = asyncHandler(
  async (req, res) => {
    const { schoolId } = req.params;

    if (!mongoose.isValidObjectId(schoolId)) {
      return res.status(400).json({
        message: "Invalid school ID."
      });
    }

    const pass = await QRPass.findOneAndUpdate(
      {
        school: schoolId,
        isActive: true
      },
      {
        $set: {
          isActive: false,
          revokedAt: new Date()
        }
      },
      {
        new: true
      }
    );

    if (!pass) {
      return res.status(404).json({
        message: "No active QR pass found."
      });
    }

    res.json({
      message: "QR pass revoked successfully."
    });
  }
);

// ISSUE ALL ELIGIBLE SCHOOL PASSES

export const issueAllQRPasses = asyncHandler(
  async (req, res) => {
    const schools =
      await ScoutProfile.find().select("_id");

    let issued = 0;
    let skipped = 0;

    for (const school of schools) {
      if (!(await checkEligibility(school._id))) {
        skipped++;
        continue;
      }

      const existing = await QRPass.findOne({
        school: school._id
      });

      if (existing) {
        skipped++;
        continue;
      }

      try {
        await QRPass.create({
          school: school._id,
          token: generateToken(),
          issuedBy: req.user._id,
          issuedAt: new Date(),
          isActive: true
        });

        issued++;

      } catch (error) {
        if (error.code === 11000) {
          skipped++;
          continue;
        }

        throw error;
      }
    }

    res.json({
      message: `${issued} QR passes issued.`,
      issued,
      skipped
    });
  }
);