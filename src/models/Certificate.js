import mongoose from "mongoose";

const certificateSchema = new mongoose.Schema({
  recipientType: { type: String, enum: ["school", "participant"], required: true },
  school: { type: mongoose.Schema.Types.ObjectId, ref: "ScoutProfile", required: true, index: true },
  participant: { type: mongoose.Schema.Types.ObjectId, ref: "Participant", default: null },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  certificateNumber: { type: String, trim: true, default: "" },
  issuedDate: { type: Date, default: Date.now },
  description: { type: String, trim: true, default: "" },
  fileUrl: { type: String, trim: true, default: "" },
  pointsAwarded: { type: Number, min: 0, default: 0 }
}, { timestamps: true });

export default mongoose.model("Certificate", certificateSchema);
