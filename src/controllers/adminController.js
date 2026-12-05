import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import ScoutProfile from "../models/ScoutProfile.js";
import Participant from "../models/Participant.js";
import Event from "../models/Event.js";
import ScoreEntry from "../models/ScoreEntry.js";
import Certificate from "../models/Certificate.js";
import AdminActivity from "../models/AdminActivity.js";

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

async function log(req, action, entityType, entityId = "", details = "") {
  await AdminActivity.create({
    admin: req.user._id, action, entityType,
    entityId: String(entityId || ""), details
  });
}

const validId = id => mongoose.Types.ObjectId.isValid(id);
const numberOrNull = value => value === "" || value === null || value === undefined ? null : Number(value);

export const dashboard = asyncHandler(async (req, res) => {
  const [totalUsers, totalProfiles, submitted, pending, participants, events, certificates, scoreTotals] = await Promise.all([
    User.countDocuments({ role: "client" }),
    ScoutProfile.countDocuments(),
    ScoutProfile.countDocuments({ status: "Submitted" }),
    ScoutProfile.countDocuments({ status: { $in: ["Draft", "Needs changes"] } }),
    Participant.countDocuments(),
    Event.countDocuments(),
    Certificate.countDocuments(),
    ScoreEntry.aggregate([{ $group: { _id: null, total: { $sum: "$points" } } }])
  ]);
  res.json({ stats: {
    totalUsers, totalProfiles, submitted, pending, participants, events,
    certificates, totalPoints: scoreTotals[0]?.total || 0
  }});
});

export const listClients = asyncHandler(async (req, res) => {
  const profiles = await ScoutProfile.find()
    .populate("user", "name email isActive")
    .sort({ createdAt: -1 });
  res.json({ profiles });
});

export const updateClient = asyncHandler(async (req, res) => {
  const allowed = [
    "status", "schoolName", "schoolAddress", "district", "schoolPhone",
    "scoutGroup", "participantCount", "leaderCount", "otherAdultCount",
    "guardianName", "guardianPhone", "guardianEmail", "guardianRole",
    "contactPersonName", "contactPersonPhone", "contactPersonPosition", "notes"
  ];
  const updates = {};
  for (const field of allowed) if (field in req.body) updates[field] = req.body[field];

  const profile = await ScoutProfile.findByIdAndUpdate(
    req.params.id, { $set: updates }, { new: true, runValidators: true }
  );
  if (!profile) return res.status(404).json({ message: "School registration not found." });

  const userUpdates = {};
  if (updates.schoolName) userUpdates.name = updates.schoolName;
  if (req.body.email !== undefined) {
    const email = String(req.body.email).trim().toLowerCase();
    if (!email) return res.status(400).json({ message: "Email cannot be empty." });
    const duplicate = await User.findOne({ email, _id: { $ne: profile.user } });
    if (duplicate) return res.status(409).json({ message: "That email is already used by another account." });
    userUpdates.email = email;
  }
  if (req.body.password) {
    if (String(req.body.password).length < 8) return res.status(400).json({ message: "Password must contain at least 8 characters." });
    userUpdates.passwordHash = await bcrypt.hash(String(req.body.password), 12);
  }
  if (Object.keys(userUpdates).length) await User.findByIdAndUpdate(profile.user, { $set: userUpdates });
  await log(req, "Updated school", "School", profile._id, profile.schoolName);
  const populated = await ScoutProfile.findById(profile._id).populate("user", "name email isActive");
  res.json({ profile: populated, message: "School updated." });
});

export const createClient = asyncHandler(async (req, res) => {
  const { schoolName, email, password } = req.body;
  if (!schoolName?.trim() || !email?.trim() || !password || password.length < 8) {
    return res.status(400).json({ message: "School name, email and password (at least 8 characters) are required." });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (await User.findOne({ email: normalizedEmail })) {
    return res.status(409).json({ message: "That email is already registered." });
  }
  const user = await User.create({
    name: schoolName.trim(), email: normalizedEmail,
    passwordHash: await bcrypt.hash(password, 12), role: "client"
  });
  const profile = await ScoutProfile.create({
    user: user._id,
    schoolName: schoolName.trim(),
    schoolAddress: req.body.schoolAddress || "",
    district: req.body.district || "",
    schoolPhone: req.body.schoolPhone || "",
    scoutGroup: req.body.scoutGroup || "",
    participantCount: Math.max(0, Number(req.body.participantCount) || 0),
    leaderCount: Math.max(0, Number(req.body.leaderCount) || 0),
    otherAdultCount: Math.max(0, Number(req.body.otherAdultCount) || 0),
    guardianName: req.body.guardianName || "",
    guardianPhone: req.body.guardianPhone || "",
    guardianEmail: req.body.guardianEmail || "",
    guardianRole: req.body.guardianRole || "",
    contactPersonName: req.body.contactPersonName || "",
    contactPersonPhone: req.body.contactPersonPhone || "",
    contactPersonPosition: req.body.contactPersonPosition || "",
    notes: req.body.notes || "",
    status: req.body.status || "Draft"
  });
  await log(req, "Created school", "School", profile._id, schoolName);
  res.status(201).json({ profile: await profile.populate("user", "name email isActive") });
});

export const deleteClient = asyncHandler(async (req, res) => {
  const profile = await ScoutProfile.findById(req.params.id);
  if (!profile) return res.status(404).json({ message: "School registration not found." });

  const certificateIds = await Certificate.find({ school: profile._id }).distinct("_id");
  await Promise.all([
    User.findByIdAndDelete(profile.user),
    Participant.deleteMany({ school: profile._id }),
    ScoreEntry.deleteMany({ $or: [{ school: profile._id }, { certificate: { $in: certificateIds } }] }),
    Certificate.deleteMany({ school: profile._id })
  ]);
  await profile.deleteOne();
  await log(req, "Deleted school and related records", "School", profile._id, profile.schoolName);
  res.json({ message: "School and its participants, scores and certificates deleted." });
});

export const setClientActive = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.userId);
  if (!user || user.role !== "client") return res.status(404).json({ message: "School account not found." });
  user.isActive = !user.isActive;
  await user.save();
  await log(req, user.isActive ? "Activated school account" : "Deactivated school account", "User", user._id, user.email);
  res.json({ message: "School account status updated.", isActive: user.isActive });
});

export const listParticipants = asyncHandler(async (req, res) => {
  const participants = await Participant.find().populate("school", "schoolName").sort({ createdAt: -1 });
  res.json({ participants });
});

export const createParticipant = asyncHandler(async (req, res) => {
  const { school, fullName } = req.body;
  if (!validId(school) || !fullName?.trim()) return res.status(400).json({ message: "Choose a school and enter the participant's name." });
  const participant = await Participant.create({
    school, fullName: fullName.trim(), scoutRank: req.body.scoutRank || "",
    age: numberOrNull(req.body.age), gender: req.body.gender || "",
    guardianName: req.body.guardianName || "", guardianPhone: req.body.guardianPhone || "", notes: req.body.notes || "",
    mobileNumber: req.body.mobileNumber || "",
    reviewStatus: req.body.reviewStatus || "Pending",
    eligibilityStatus: req.body.eligibilityStatus || (req.body.gender === "Female" ? "Needs admin review" : "Pending review")
  });
  await ScoutProfile.findByIdAndUpdate(school, { $inc: { participantCount: 1 } });
  await log(req, "Added participant", "Participant", participant._id, participant.fullName);
  res.status(201).json({ participant });
});

export const updateParticipant = asyncHandler(async (req, res) => {
  const allowed = ["school", "fullName", "scoutRank", "age", "gender", "guardianName", "guardianPhone", "notes", "mobileNumber", "reviewStatus", "eligibilityStatus"];
  const updates = {};
  for (const key of allowed) if (key in req.body) updates[key] = key === "age" ? numberOrNull(req.body[key]) : req.body[key];
  if ("gender" in updates && !("eligibilityStatus" in updates)) {
    updates.eligibilityStatus = updates.gender === "Female" ? "Needs admin review" : "Pending review";
    updates.reviewStatus = "Pending";
  }
  const existing = await Participant.findById(req.params.id);
  if (!existing) return res.status(404).json({ message: "Participant not found." });
  const oldSchoolId = String(existing.school);
  const participant = await Participant.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true }).populate("school", "schoolName");
  if (updates.school && String(updates.school) !== oldSchoolId) {
    await ScoutProfile.findByIdAndUpdate(oldSchoolId, { $inc: { participantCount: -1 } });
    await ScoutProfile.findByIdAndUpdate(updates.school, { $inc: { participantCount: 1 } });
    const participantCertificates = await Certificate.find({ participant: participant._id }).select("_id");
    const certIds = participantCertificates.map(c => c._id);
    await Certificate.updateMany({ _id: { $in: certIds } }, { $set: { school: updates.school } });
    await ScoreEntry.updateMany({ certificate: { $in: certIds } }, { $set: { school: updates.school } });
  }
  await log(req, "Updated participant", "Participant", participant._id, participant.fullName);
  res.json({ participant });
});

export const deleteParticipant = asyncHandler(async (req, res) => {
  const participant = await Participant.findByIdAndDelete(req.params.id);
  if (!participant) return res.status(404).json({ message: "Participant not found." });
  await ScoutProfile.findByIdAndUpdate(participant.school, { $inc: { participantCount: -1 } });
  const certificates = await Certificate.find({ participant: participant._id }).select("_id");
  const certificateIds = certificates.map(c => c._id);
  await Certificate.deleteMany({ participant: participant._id });
  await ScoreEntry.deleteMany({ certificate: { $in: certificateIds } });
  await log(req, "Deleted participant", "Participant", participant._id, participant.fullName);
  res.json({ message: "Participant deleted." });
});

export const listEvents = asyncHandler(async (req, res) => {
  res.json({ events: await Event.find().sort({ date: 1, createdAt: -1 }) });
});

export const createEvent = asyncHandler(async (req, res) => {
  if (!req.body.name?.trim()) return res.status(400).json({ message: "Event name is required." });
  const event = await Event.create({
    name: req.body.name.trim(), category: req.body.category || "Sports",
    description: req.body.description || "", date: req.body.date || null,
    location: req.body.location || "", scoringMode: req.body.scoringMode || "both",
    positionPoints: req.body.positionPoints || { "1": 100, "2": 75, "3": 50 },
    isActive: req.body.isActive !== false
  });
  await log(req, "Created event", "Event", event._id, event.name);
  res.status(201).json({ event });
});

export const updateEvent = asyncHandler(async (req, res) => {
  const allowed = ["name", "category", "description", "date", "location", "scoringMode", "positionPoints", "isActive"];
  const updates = {};
  for (const key of allowed) if (key in req.body) updates[key] = req.body[key];
  if ("date" in updates && !updates.date) updates.date = null;
  const event = await Event.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true, runValidators: true });
  if (!event) return res.status(404).json({ message: "Event not found." });
  await log(req, "Updated event", "Event", event._id, event.name);
  res.json({ event });
});

export const deleteEvent = asyncHandler(async (req, res) => {
  const event = await Event.findByIdAndDelete(req.params.id);
  if (!event) return res.status(404).json({ message: "Event not found." });
  await ScoreEntry.updateMany({ event: event._id }, { $set: { event: null } });
  await log(req, "Deleted event", "Event", event._id, event.name);
  res.json({ message: "Event deleted. Existing score records were retained." });
});

export const listScores = asyncHandler(async (req, res) => {
  const scores = await ScoreEntry.find()
    .populate("school", "schoolName district")
    .populate("event", "name category")
    .populate("awardedBy", "name email")
    .sort({ createdAt: -1 });
  res.json({ scores });
});

export const createScore = asyncHandler(async (req, res) => {
  const { school, title, category } = req.body;
  if (!validId(school) || !title?.trim() || !["Sports", "Scouting", "Achievement"].includes(category)) {
    return res.status(400).json({ message: "Choose a school, category and score title." });
  }
  const event = req.body.event && validId(req.body.event) ? await Event.findById(req.body.event) : null;
  if (req.body.event && !event) return res.status(404).json({ message: "Selected event was not found." });

  let points = Number(req.body.points);
  const position = numberOrNull(req.body.position);
  if (event && position !== null && (event.scoringMode === "position" || event.scoringMode === "both")) {
    const map = event.positionPoints instanceof Map ? Object.fromEntries(event.positionPoints) : (event.positionPoints || {});
    if (map[String(position)] !== undefined) points = Number(map[String(position)]);
  }
  if (!Number.isFinite(points) || Math.abs(points) > 100000) return res.status(400).json({ message: "Enter valid points." });

  const score = await ScoreEntry.create({
    school, event: event?._id || null, category, title: title.trim(),
    marks: numberOrNull(req.body.marks), maxMarks: numberOrNull(req.body.maxMarks),
    position, points, description: req.body.description || "",
    evidenceUrl: req.body.evidenceUrl || "", awardedBy: req.user._id
  });
  await log(req, "Awarded points", "Score", score._id, `${title}: ${points} points`);
  res.status(201).json({ score });
});

export const updateScore = asyncHandler(async (req, res) => {
  const score = await ScoreEntry.findById(req.params.id);
  if (!score) return res.status(404).json({ message: "Score record not found." });
  const allowed = ["school", "event", "category", "title", "marks", "maxMarks", "position", "points", "description", "evidenceUrl"];
  for (const key of allowed) if (key in req.body) {
    if (["marks", "maxMarks", "position", "points"].includes(key)) score[key] = numberOrNull(req.body[key]);
    else score[key] = req.body[key] || (key === "event" ? null : "");
  }
  if (score.event) {
    const event = await Event.findById(score.event);
    if (event && score.position && (event.scoringMode === "position" || event.scoringMode === "both")) {
      const map = event.positionPoints instanceof Map ? Object.fromEntries(event.positionPoints) : (event.positionPoints || {});
      if (map[String(score.position)] !== undefined) score.points = Number(map[String(score.position)]);
    }
  }
  await score.save();
  await log(req, "Edited points", "Score", score._id, `${score.title}: ${score.points} points`);
  res.json({ score });
});

export const deleteScore = asyncHandler(async (req, res) => {
  const score = await ScoreEntry.findByIdAndDelete(req.params.id);
  if (!score) return res.status(404).json({ message: "Score record not found." });
  await log(req, "Removed points", "Score", score._id, `${score.title}: ${score.points} points`);
  res.json({ message: "Score record deleted. Rankings have been recalculated." });
});

export const listCertificates = asyncHandler(async (req, res) => {
  const certificates = await Certificate.find()
    .populate("school", "schoolName")
    .populate("participant", "fullName")
    .sort({ issuedDate: -1, createdAt: -1 });
  res.json({ certificates });
});

export const createCertificate = asyncHandler(async (req, res) => {
  const { recipientType, school, title } = req.body;
  if (!["school", "participant"].includes(recipientType) || !validId(school) || !title?.trim()) {
    return res.status(400).json({ message: "Choose a valid recipient type, school and certificate title." });
  }
  if (recipientType === "participant" && (!validId(req.body.participant) || !await Participant.findOne({ _id: req.body.participant, school }))) {
    return res.status(400).json({ message: "Choose a participant belonging to the selected school." });
  }
  const certificate = await Certificate.create({
    recipientType, school, participant: recipientType === "participant" ? req.body.participant : null,
    title: title.trim(), certificateNumber: req.body.certificateNumber || "",
    issuedDate: req.body.issuedDate || Date.now(), description: req.body.description || "",
    fileUrl: req.body.fileUrl || "", pointsAwarded: Number(req.body.pointsAwarded) || 0
  });
  if (certificate.pointsAwarded > 0) {
    await ScoreEntry.create({
      school, certificate: certificate._id, category: "Achievement",
      title: `Certificate: ${certificate.title}`, points: certificate.pointsAwarded,
      description: certificate.certificateNumber, awardedBy: req.user._id
    });
  }
  await log(req, "Issued certificate", "Certificate", certificate._id, certificate.title);
  res.status(201).json({ certificate });
});

export const updateCertificate = asyncHandler(async (req, res) => {
  const certificate = await Certificate.findById(req.params.id);
  if (!certificate) return res.status(404).json({ message: "Certificate not found." });
  const allowed = ["recipientType", "school", "participant", "title", "certificateNumber", "issuedDate", "description", "fileUrl", "pointsAwarded"];
  for (const key of allowed) if (key in req.body) certificate[key] = req.body[key];
  if (certificate.recipientType === "school") certificate.participant = null;
  if (certificate.recipientType === "participant" && !await Participant.findOne({ _id: certificate.participant, school: certificate.school })) {
    return res.status(400).json({ message: "The selected participant does not belong to that school." });
  }
  await certificate.save();
  const linkedScore = await ScoreEntry.findOne({ certificate: certificate._id });
  if (Number(certificate.pointsAwarded) > 0) {
    if (linkedScore) {
      linkedScore.school = certificate.school;
      linkedScore.title = `Certificate: ${certificate.title}`;
      linkedScore.points = Number(certificate.pointsAwarded);
      linkedScore.description = certificate.certificateNumber;
      await linkedScore.save();
    } else {
      await ScoreEntry.create({
        school: certificate.school, certificate: certificate._id, category: "Achievement",
        title: `Certificate: ${certificate.title}`, points: Number(certificate.pointsAwarded),
        description: certificate.certificateNumber, awardedBy: req.user._id
      });
    }
  } else if (linkedScore) await linkedScore.deleteOne();
  await log(req, "Updated certificate", "Certificate", certificate._id, certificate.title);
  res.json({ certificate });
});

export const deleteCertificate = asyncHandler(async (req, res) => {
  const certificate = await Certificate.findByIdAndDelete(req.params.id);
  if (!certificate) return res.status(404).json({ message: "Certificate not found." });
  await ScoreEntry.deleteOne({ certificate: certificate._id });
  await log(req, "Deleted certificate", "Certificate", certificate._id, certificate.title);
  res.json({ message: "Certificate deleted." });
});

export const leaderboard = asyncHandler(async (req, res) => {
  const category = req.query.category;
  const match = ["Sports", "Scouting", "Achievement"].includes(category) ? { category } : {};
  const [totals, schools] = await Promise.all([
    ScoreEntry.aggregate([
      { $match: match },
      { $group: { _id: "$school", points: { $sum: "$points" }, entries: { $sum: 1 } } }
    ]),
    ScoutProfile.find().select("schoolName district").lean()
  ]);
  const totalsMap = new Map(totals.map(row => [String(row._id), row]));
  const rows = schools.map(school => {
    const total = totalsMap.get(String(school._id));
    return {
      schoolId: school._id,
      schoolName: school.schoolName || "Unnamed school",
      district: school.district || "",
      points: total?.points || 0,
      scoreEntries: total?.entries || 0
    };
  }).sort((a, b) => b.points - a.points || a.schoolName.localeCompare(b.schoolName));

  let previousPoints = null;
  let currentRank = 0;
  rows.forEach((row, index) => {
    if (row.points !== previousPoints) currentRank = index + 1;
    row.rank = currentRank;
    previousPoints = row.points;
  });
  res.json({ leaderboard: rows });
});

export const activityLog = asyncHandler(async (req, res) => {
  const activities = await AdminActivity.find().populate("admin", "name email").sort({ createdAt: -1 }).limit(150);
  res.json({ activities });
});

export const exportData = asyncHandler(async (req, res) => {
  const [schools, participants, scores, certificates, events] = await Promise.all([
    ScoutProfile.find().populate("user", "name email"),
    Participant.find().populate("school", "schoolName"),
    ScoreEntry.find().populate("school", "schoolName").populate("event", "name"),
    Certificate.find().populate("school", "schoolName").populate("participant", "fullName"),
    Event.find()
  ]);
  res.json({ exportedAt: new Date().toISOString(), schools, participants, scores, certificates, events });
});
