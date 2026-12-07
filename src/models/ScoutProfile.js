import mongoose from "mongoose";

const scoutProfileSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    unique: true
  },

  schoolName: { type: String, trim: true, default: "" },
  schoolAddress: { type: String, trim: true, default: "" },
  district: { type: String, trim: true, default: "" },
  schoolPhone: { type: String, trim: true, default: "" },
  scoutGroup: { type: String, trim: true, default: "" },

  participantCount: { type: Number, min: 0, default: 0 },
  leaderCount: { type: Number, min: 0, default: 0 },
  otherAdultCount: { type: Number, min: 0, default: 0 },

  guardianName: { type: String, trim: true, default: "" },
  guardianPhone: { type: String, trim: true, default: "" },
  guardianEmail: { type: String, trim: true, default: "" },
  guardianRole: { type: String, trim: true, default: "" },

  contactPersonName: { type: String, trim: true, default: "" },
  contactPersonPhone: { type: String, trim: true, default: "" },
  contactPersonPosition: { type: String, trim: true, default: "" },

  notes: { type: String, default: "" },

  applicationDocuments: {
    postalIdentity: { type: Boolean, default: false },
    parentsAcceptance: { type: Boolean, default: false },
    healthApplication: { type: Boolean, default: false }
  },

  status: {
    type: String,
    enum: ["Draft", "Submitted", "Approved", "Needs changes"],
    default: "Draft"
  }

}, { timestamps: true });

export default mongoose.model("ScoutProfile", scoutProfileSchema);