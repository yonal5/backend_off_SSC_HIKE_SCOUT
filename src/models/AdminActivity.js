import mongoose from "mongoose";

const adminActivitySchema = new mongoose.Schema({
  admin: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, required: true, trim: true },
  entityType: { type: String, required: true, trim: true },
  entityId: { type: String, default: "" },
  details: { type: String, trim: true, default: "" }
}, { timestamps: true });

export default mongoose.model("AdminActivity", adminActivitySchema);
