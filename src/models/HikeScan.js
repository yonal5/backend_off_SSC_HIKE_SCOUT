import mongoose from "mongoose";

const hikeScanSchema = new mongoose.Schema(
  {
    school: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ScoutProfile",
      required: true
    },

    checkpoint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HikeCheckpoint",
      required: true
    },

    direction: {
      type: String,
      enum: ["arrival", "departure"],
      required: true
    },

    scannedAt: {
      type: Date,
      default: Date.now,
      required: true
    },

    timeSource: { type: String, enum: ["server", "device"], default: "server" },
    receivedAt: { type: Date, default: Date.now },
    operationId: { type: String, default: undefined },
    tokenHash: { type: String, select: false },

    scannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    }
  },
  { timestamps: true }
);

// Prevent duplicate scans for each school,
// checkpoint and direction.
hikeScanSchema.index(
  {
    school: 1,
    checkpoint: 1,
    direction: 1
  },
  {
    unique: true
  }
);

hikeScanSchema.index({ scannedBy: 1, operationId: 1 }, { unique: true, partialFilterExpression: { operationId: { $type: "string" } } });

export default mongoose.model(
  "HikeScan",
  hikeScanSchema
);