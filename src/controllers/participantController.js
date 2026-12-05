
import Participant from "../models/Participant.js";
import ScoutProfile from "../models/ScoutProfile.js";

export const getMyParticipants = async (req, res) => {
  try {
    const profile = await ScoutProfile.findOne({ user: req.user._id });

    if (!profile) {
      return res.status(404).json({ message: "School profile not found." });
    }

    const participants = await Participant.find({
      school: profile._id
    }).sort({ createdAt: 1 });

    res.json({ participants });
  } catch (error) {
    res.status(500).json({ message: "Could not load participants." });
  }
};

export const syncParticipants = async (req, res) => {
  try {
    const profile = await ScoutProfile.findOne({ user: req.user._id });

    if (!profile) {
      return res.status(404).json({ message: "School profile not found." });
    }

    const participants = req.body.participants;

    if (!Array.isArray(participants) || participants.length > 200) {
      return res.status(400).json({ message: "Invalid participant list." });
    }

    for (const person of participants) {
      if (
        !person.fullName?.trim() ||
        !Number.isInteger(Number(person.age)) ||
        Number(person.age) < 1 ||
        !["Male", "Female"].includes(person.gender)
      ) {
        return res.status(400).json({
          message: "Every scout needs a valid name, age and gender."
        });
      }
    }

    const cleaned = participants.map(person => ({
      school: profile._id,
      fullName: person.fullName.trim(),
      age: Number(person.age),
      gender: person.gender,
      mobileNumber: person.mobileNumber || "",
      scoutRank: person.scoutRank || "",
      eligibilityStatus:
        person.gender === "Female"
          ? "Needs admin review"
          : "Pending review"
    }));

    await Participant.deleteMany({ school: profile._id });

    const saved = cleaned.length
      ? await Participant.insertMany(cleaned)
      : [];

    res.json({
      message: "Participants saved successfully.",
      participants: saved
    });
  } catch (error) {
    res.status(500).json({ message: "Could not save participants." });
  }
};
