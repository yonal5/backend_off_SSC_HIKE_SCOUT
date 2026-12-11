import mongoose from "mongoose";

const offlineReceiptSchema = new mongoose.Schema(
  {
    operationId: {
      type: String,
      required: true
    },

    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },

    score: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ScoreEntry",
      required: true
    },

    payloadHash: {
      type: String,
      required: true
    }
  },
  {
    timestamps: true
  }
);

offlineReceiptSchema.index(
  {
    owner: 1,
    operationId: 1
  },
  {
    unique: true
  }
);

export default mongoose.model(
  "OfflineReceipt",
  offlineReceiptSchema
);