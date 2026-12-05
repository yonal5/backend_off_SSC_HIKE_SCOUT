
import mongoose from "mongoose";

const participantSchema = new mongoose.Schema({
  school: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ScoutProfile",
    required: true,
    index: true
  },
  fullName: {
    type: String,
    required: true,
    trim: true
  },
  age: {
    type: Number,
    required: true,
    min: 1,
    max: 100
  },
  gender: {
    type: String,
    enum: ["Male", "Female"],
    required: true
  },
  mobileNumber: {
    type: String,
    default: ""
  },
  scoutRank: {
    type: String,
    default: ""
  },
  reviewStatus: {
    type: String,
    enum: ["Pending", "Approved", "Rejected"],
    default: "Pending"
  },
  eligibilityStatus: {
    type: String,
    enum: ["Pending review", "Eligible", "Needs admin review"],
    default: "Pending review"
  }
}, { timestamps: true });

export default mongoose.model("Participant", participantSchema);
