import Participant from "../models/Participant.js";
import ScoutProfile from "../models/ScoutProfile.js";

const asyncHandler = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

export const listMyParticipants = asyncHandler(async (req, res) => {
  const profile = await ScoutProfile.findOne({ user: req.user._id });
  if (!profile) return res.status(404).json({ message: "School profile not found." });
  const participants = await Participant.find({ school: profile._id }).sort({ createdAt: 1 });
  res.json({ participants, school: profile });
});

export const createMyParticipant = asyncHandler(async (req, res) => {
  const profile = await ScoutProfile.findOne({ user: req.user._id });
  if (!profile) return res.status(404).json({ message: "School profile not found." });
  const { fullName, age, gender, mobileNumber } = req.body;
  if (!String(fullName || "").trim()) return res.status(400).json({ message: "Participant full name is required." });
  const parsedAge = age === "" || age == null ? null : Number(age);
  if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 100)) {
    return res.status(400).json({ message: "Enter a valid participant age." });
  }
  if (gender && !["Male", "Female"].includes(gender)) return res.status(400).json({ message: "Choose Male or Female." });
  const participant = await Participant.create({
    school: profile._id,
    fullName: String(fullName).trim(),
    age: parsedAge,
    gender: gender || "",
    mobileNumber: String(mobileNumber || "").trim(),
    eligibilityStatus: gender === "Female" ? "Needs admin review" : "Pending review",
    reviewStatus: "Pending"
  });
  profile.participantCount = await Participant.countDocuments({ school: profile._id });
  await profile.save();
  res.status(201).json({ participant, message: "Participant added. Awaiting admin review." });
});

export const updateMyParticipant = asyncHandler(async (req, res) => {
  const profile = await ScoutProfile.findOne({ user: req.user._id });
  if (!profile) return res.status(404).json({ message: "School profile not found." });
  const participant = await Participant.findOne({ _id: req.params.id, school: profile._id });
  if (!participant) return res.status(404).json({ message: "Participant not found in your school." });
  const { fullName, age, gender, mobileNumber } = req.body;
  if (fullName !== undefined) {
    if (!String(fullName).trim()) return res.status(400).json({ message: "Participant full name is required." });
    participant.fullName = String(fullName).trim();
  }
  if (age !== undefined) {
    const parsedAge = age === "" || age == null ? null : Number(age);
    if (parsedAge !== null && (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 100)) return res.status(400).json({ message: "Enter a valid participant age." });
    participant.age = parsedAge;
  }
  if (gender !== undefined) {
    if (gender && !["Male", "Female"].includes(gender)) return res.status(400).json({ message: "Choose Male or Female." });
    participant.gender = gender;
    participant.eligibilityStatus = gender === "Female" ? "Needs admin review" : "Pending review";
    participant.reviewStatus = "Pending";
  }
  if (mobileNumber !== undefined) participant.mobileNumber = String(mobileNumber).trim();
  await participant.save();
  res.json({ participant, message: "Participant updated." });
});

export const deleteMyParticipant = asyncHandler(async (req, res) => {
  const profile = await ScoutProfile.findOne({ user: req.user._id });
  if (!profile) return res.status(404).json({ message: "School profile not found." });
  const participant = await Participant.findOneAndDelete({ _id: req.params.id, school: profile._id });
  if (!participant) return res.status(404).json({ message: "Participant not found in your school." });
  profile.participantCount = await Participant.countDocuments({ school: profile._id });
  await profile.save();
  res.json({ message: "Participant deleted." });
});
