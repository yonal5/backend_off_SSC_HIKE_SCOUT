import mongoose from "mongoose";

const scoreEntrySchema = new mongoose.Schema({
  school: { type: mongoose.Schema.Types.ObjectId, ref: "ScoutProfile", required: true, index: true },
  event: { type: mongoose.Schema.Types.ObjectId, ref: "Event", default: null },
  certificate: { type: mongoose.Schema.Types.ObjectId, ref: "Certificate", default: null },
  category: { type: String, enum: ["Sports", "Scouting", "Achievement"], required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  marks: { type: Number, default: null },
  maxMarks: { type: Number, default: null },
  position: { type: Number, min: 1, default: null },
  points: { type: Number, required: true, min: -100000, max: 100000 },
  description: { type: String, trim: true, default: "" },
  evidenceUrl: { type: String, trim: true, default: "" },
  awardedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true });

export default mongoose.model("ScoreEntry", scoreEntrySchema);
