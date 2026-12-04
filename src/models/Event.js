import mongoose from "mongoose";

const eventSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 140 },
  category: { type: String, enum: ["Sports", "Scouting", "Achievement"], default: "Sports", index: true },
  description: { type: String, trim: true, default: "" },
  date: { type: Date, default: null },
  location: { type: String, trim: true, default: "" },
  scoringMode: { type: String, enum: ["manual", "position", "both"], default: "both" },
  positionPoints: {
    type: Map,
    of: Number,
    default: () => ({ "1": 100, "2": 75, "3": 50 })
  },
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

export default mongoose.model("Event", eventSchema);
