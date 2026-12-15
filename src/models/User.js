
import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
    maxlength: 100
  },

  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true
  },

  passwordHash: {
    type: String,
    required: true
  },

  role: {
    type: String,
    enum: ["client", "admin"],
    default: "client"
  },

  adminType: {
    type: String,
    enum: [
      "main",
      "registration",
      "event",
      "checkpoint",
      null
    ],
    default: null
  },

  // CUSTOM ACCOUNT AVATAR

  avatarUrl: {
    type: String,
    trim: true,
    default: "/school-logo.png",
    maxlength: 250,
    match: /^(?:\/[A-Za-z0-9_-]+\.(png|jpe?g|webp|gif|svg))?$/i
  },

  isActive: {
    type: Boolean,
    default: true
  }

}, { timestamps: true });

export default mongoose.model("User", userSchema);
