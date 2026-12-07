
import mongoose from "mongoose";

const scoutRecordSchema = new mongoose.Schema({
  school: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ScoutProfile",
    required: true,
    index: true
  },
  participant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Participant",
    required: true,
    index: true
  },
  scoutName: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    enum: ["Observation", "Challenge"],
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 150
  },
  description: {
    type: String,
    required: true,
    trim: true,
    maxlength: 3000
  },
  recordDate: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

export default mongoose.model("ScoutRecord", scoutRecordSchema);
