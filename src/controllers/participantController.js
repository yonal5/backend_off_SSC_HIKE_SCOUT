import ScoutRecord from "../models/ScoutRecord.js";
import ScoutProfile from "../models/ScoutProfile.js";
import Participant from "../models/Participant.js";

export const getMyScoutRecords = async (req, res) => {
  try {
    const profile = await ScoutProfile.findOne({
      user: req.user._id
    });

    if (!profile) {
      return res.status(404).json({
        message: "School profile not found."
      });
    }

    const records = await ScoutRecord.find({
      school: profile._id
    }).sort({
      recordDate: -1,
      createdAt: -1
    });

    res.json({ records });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Could not load scout records."
    });
  }
};

export const createScoutRecord = async (req, res) => {
  try {
    const profile = await ScoutProfile.findOne({
      user: req.user._id
    });

    if (!profile) {
      return res.status(404).json({
        message: "School profile not found."
      });
    }

    const {
      participantId,
      category,
      title,
      description,
      recordDate
    } = req.body;

    if (
      !participantId ||
      !["Observation", "Challenge"].includes(category)
    ) {
      return res.status(400).json({
        message: "Select a scout and a valid category."
      });
    }

    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({
        message: "Enter a title and description."
      });
    }

    const scout = await Participant.findOne({
      _id: participantId,
      school: profile._id
    });

    if (!scout) {
      return res.status(404).json({
        message: "Scout not found in your school."
      });
    }

    const oppositeCategory =
      category === "Observation"
        ? "Challenge"
        : "Observation";

    const existingOppositeRecord = await ScoutRecord.findOne({
      school: profile._id,
      participant: scout._id,
      category: oppositeCategory
    });

    if (existingOppositeRecord) {
      return res.status(409).json({
        message: `${scout.fullName} is already assigned to ${oppositeCategory} and cannot be added to ${category}.`
      });
    }

    const record = await ScoutRecord.create({
      school: profile._id,
      participant: scout._id,
      scoutName: scout.fullName,
      category,
      title: title.trim(),
      description: description.trim(),
      ...(recordDate ? { recordDate } : {})
    });

    res.status(201).json({
      message: "Scout record saved successfully.",
      record
    });

  } catch (error) {
    console.error("Create scout record:", error);

    res.status(500).json({
      message: "Could not save scout record."
    });
  }
};

export const deleteScoutRecord = async (req, res) => {
  try {
    const profile = await ScoutProfile.findOne({
      user: req.user._id
    });

    if (!profile) {
      return res.status(404).json({
        message: "School profile not found."
      });
    }

    const record = await ScoutRecord.findOneAndDelete({
      _id: req.params.id,
      school: profile._id
    });

    if (!record) {
      return res.status(404).json({
        message: "Record not found."
      });
    }

    res.json({
      message: "Record deleted successfully."
    });

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Could not delete scout record."
    });
  }
};