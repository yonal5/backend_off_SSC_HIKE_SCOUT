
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
        Number(person.age) > 100 ||
        !["Male", "Female"].includes(person.gender)
      ) {
        return res.status(400).json({
          message: "Every scout needs a valid name, age and gender."
        });
      }
    }

    const existing = await Participant.find({ school: profile._id });
    const existingIds = new Set(existing.map(p => String(p._id)));
    const existingById = new Map(existing.map(p => [String(p._id), p]));

    const submittedIds = participants
      .filter(person => person._id)
      .map(person => String(person._id));

    if (submittedIds.some(id => !existingIds.has(id))) {
      return res.status(400).json({
        message: "Invalid scout record. Please reload the page."
      });
    }

    const keepIds = [];

    for (const person of participants) {
      const data = {
        fullName: person.fullName.trim(),
        age: Number(person.age),
        gender: person.gender,
        mobileNumber: person.mobileNumber || "",
        scoutRank: person.scoutRank || "",
        eligibilityStatus:
          person.gender === "Female"
            ? "Needs admin review"
            : "Pending review"
      };

      if (person._id) {
        const prior = existingById.get(String(person._id));
        const changed = ["fullName", "age", "gender", "scoutRank"].some(key => String(prior[key] ?? "") !== String(data[key] ?? ""));
        if (changed) data.reviewStatus = "Pending";
        else data.eligibilityStatus = prior.eligibilityStatus;
        const updated = await Participant.findOneAndUpdate(
          { _id: person._id, school: profile._id },
          { $set: data },
          { new: true, runValidators: true }
        );

        keepIds.push(updated._id);
      } else {
        const created = await Participant.create({
          ...data,
          school: profile._id
        });

        keepIds.push(created._id);
      }
    }

    // Remove only scouts removed from the school's submitted list.
    await Participant.deleteMany({
      school: profile._id,
      _id: { $nin: keepIds }
    });

    const saved = await Participant.find({
      school: profile._id
    }).sort({ createdAt: 1 });

    res.json({
      message: "Participants saved successfully.",
      participants: saved
    });
  } catch (error) {
    console.error("Sync participants:", error);
    res.status(500).json({ message: "Could not save participants." });
  }
};