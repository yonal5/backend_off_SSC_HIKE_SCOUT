import mongoose from "mongoose";

const participantSchema = new mongoose.Schema({
  school: { type: mongoose.Schema.Types.ObjectId, ref: "ScoutProfile", required: true, index: true },
  fullName: { type: String, required: true, trim: true, maxlength: 120 },
  scoutRank: { type: String, trim: true, default: "" },
  age: { type: Number, min: 1, max: 100, default: null },
  gender: { type: String, enum: ["Male", "Female", ""], default: "" },
  mobileNumber: { type: String, trim: true, default: "" },
  guardianName: { type: String, trim: true, default: "" },
  guardianPhone: { type: String, trim: true, default: "" },
  notes: { type: String, trim: true, default: "" },
  reviewStatus: { type: String, enum: ["Pending", "Approved", "Rejected"], default: "Pending" },
  eligibilityStatus: { type: String, enum: ["Pending review", "Eligible", "Needs admin review"], default: "Pending review" }
}, { timestamps: true });

export default mongoose.model("Participant", participantSchema);
