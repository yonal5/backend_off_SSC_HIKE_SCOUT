import mongoose from "mongoose";

const actor = { type: mongoose.Schema.Types.ObjectId, ref: "User" };
const emergencyIncidentSchema = new mongoose.Schema({
  requestId: { type: String, required: true, maxlength: 36 },
  reporter: { ...actor, required: true },
  reporterName: { type: String, required: true, maxlength: 200 },
  checkpoint: { type: mongoose.Schema.Types.ObjectId, ref: "HikeCheckpoint", default: null },
  location: { type: String, required: true, maxlength: 250 },
  schoolName: { type: String, default: "", maxlength: 160 },
  category: { type: String, enum: ["Medical", "Missing group", "Route hazard", "Other"], required: true },
  urgency: { type: String, enum: ["Urgent", "Critical"], required: true },
  description: { type: String, required: true, maxlength: 1000 },
  status: { type: String, enum: ["Open", "Acknowledged", "Resolved"], default: "Open", index: true },
  acknowledgedBy: { ...actor, default: null },
  acknowledgedAt: { type: Date, default: null },
  resolvedBy: { ...actor, default: null },
  resolvedAt: { type: Date, default: null },
  resolution: { type: String, default: "", maxlength: 1000 }
}, { timestamps: true });
emergencyIncidentSchema.index({ reporter: 1, requestId: 1 }, { unique: true });
emergencyIncidentSchema.index({ status: 1, createdAt: -1 });
export default mongoose.model("EmergencyIncident", emergencyIncidentSchema);
