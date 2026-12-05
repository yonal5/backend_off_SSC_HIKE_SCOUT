
import ScoutProfile from "../models/ScoutProfile.js";
import Participant from "../models/Participant.js";

const fields = [
  "schoolName",
  "schoolAddress",
  "district",
  "schoolPhone",
  "scoutGroup",
  "leaderCount",
  "otherAdultCount",
  "guardianName",
  "guardianPhone",
  "guardianEmail",
  "guardianRole",
  "contactPersonName",
  "contactPersonPhone",
  "contactPersonPosition",
  "notes"
];

export async function getMyProfile(req, res) {
  const profile = await ScoutProfile.findOne({
    user: req.user._id
  });

  res.json({ profile });
}

export async function updateMyProfile(req, res) {
  const updates = {};

  for (const field of fields) {
    if (field in req.body) {
      updates[field] = req.body[field];
    }
  }

  for (const field of ["participantCount", "leaderCount", "otherAdultCount"]) {
    if (field in updates) {
      const number = Number(updates[field]);

      if (!Number.isInteger(number) || number < 0) {
        return res.status(400).json({
          message: `${field} must be a valid non-negative whole number.`
        });
      }

      updates[field] = number;
    }
  }

  updates.participantCount = await Participant.countDocuments({ school: (await ScoutProfile.findOne({ user: req.user._id }))?._id });

  const profile = await ScoutProfile.findOneAndUpdate(
    { user: req.user._id },
    { $set: updates },
    {
      new: true,
      upsert: true,
      runValidators: true
    }
  );

  res.json({
    profile,
    message: "School registration saved successfully."
  });
}
