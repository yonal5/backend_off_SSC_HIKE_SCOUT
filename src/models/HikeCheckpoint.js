import mongoose from "mongoose";

const hikeCheckpointSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100
    },

    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true
    },

    kind: {
      type: String,
      enum: ["start", "checkpoint", "finish"],
      default: "checkpoint"
    },

    location: {
      type: String,
      trim: true,
      default: ""
    },

    order: {
      type: Number,
      default: 1,
      min: 0
    },

    isActive: {
      type: Boolean,
      default: true
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

export default mongoose.model(
  "HikeCheckpoint",
  hikeCheckpointSchema
);