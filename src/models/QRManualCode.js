import mongoose from "mongoose";

const schema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
    match: /^[0-9]{6}$/
  },

  tokenHash: {
    type: String,
    required: true,
    unique: true,
    immutable: true,
    match: /^[0-9a-f]{64}$/
  },

  pass: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "QRPass",
    required: true,
    immutable: true
  }

}, { timestamps: true });

export default mongoose.model("QRManualCode", schema);
