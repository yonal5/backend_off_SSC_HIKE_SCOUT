import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";
dotenv.config();
const { MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!MONGODB_URI || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error("Set MongoDB and ADMIN_* values in .env");
if (ADMIN_PASSWORD.length < 12) throw new Error("Use an admin password of at least 12 characters.");
await mongoose.connect(MONGODB_URI);
const email = ADMIN_EMAIL.toLowerCase().trim();
const existing = await User.findOne({ email });
if (existing) {
  existing.role = "admin";
  existing.isActive = true;
  existing.passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);
  await existing.save();
  console.log("Existing account promoted to admin and password reset.");
} else {
  await User.create({ name: ADMIN_NAME, email, passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12), role: "admin" });
  console.log("Admin account created.");
}
await mongoose.disconnect();
