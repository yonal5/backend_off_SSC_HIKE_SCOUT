import express from "express";
import mongoose from "mongoose";
import EmergencyIncident from "../models/EmergencyIncident.js";
import HikeCheckpoint from "../models/HikeCheckpoint.js";
import { protect, adminOnly, allowAdminTypes, mainAdminOnly } from "../middleware/auth.js";

const router = express.Router();
const run = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const clean = v => typeof v === "string" ? v.trim() : "";
const validId = v => typeof v === "string" && mongoose.isValidObjectId(v);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const main = req => req.user.adminType === "main";
const reject = (res, message, status = 400) => res.status(status).json({ message });
router.use(protect, adminOnly, allowAdminTypes("checkpoint"));
router.use((req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

router.get("/summary", mainAdminOnly, run(async (req, res) => {
  const [open, acknowledged] = await Promise.all([
    EmergencyIncident.countDocuments({ status: "Open" }),
    EmergencyIncident.countDocuments({ status: "Acknowledged" })
  ]);
  res.json({ open, acknowledged, checkedAt: new Date() });
}));

router.get("/incidents", run(async (req, res) => {
  const scope = main(req) ? {} : { reporter: req.user._id };
  // Never truncate active emergencies. Only resolved history is limited.
  const [active, history] = await Promise.all([
    EmergencyIncident.find({ ...scope, status: { $in: ["Open", "Acknowledged"] } }).sort({ createdAt: -1 }).lean(),
    EmergencyIncident.find({ ...scope, status: "Resolved" }).sort({ resolvedAt: -1 }).limit(100).lean()
  ]);
  res.json({ incidents: [...active, ...history], checkedAt: new Date() });
}));

router.post("/incidents", run(async (req, res) => {
  const body = req.body || {};
  const requestId = clean(body.requestId).toLowerCase();
  const checkpoint = clean(body.checkpoint);
  const location = clean(body.location);
  const schoolName = clean(body.schoolName);
  const category = clean(body.category);
  const urgency = clean(body.urgency);
  const description = clean(body.description);
  if (!uuid.test(requestId) || !location || location.length > 250 || schoolName.length > 160 ||
      !["Medical", "Missing group", "Route hazard", "Other"].includes(category) ||
      !["Urgent", "Critical"].includes(urgency) || !description || description.length > 1000 ||
      (checkpoint && !validId(checkpoint))) return reject(res, "Invalid emergency report details.");
  const key = { reporter: req.user._id, requestId };
  const payload = { checkpoint: checkpoint || null, location, schoolName, category, urgency, description };
  const existing = await EmergencyIncident.findOne(key);
  const respondExisting = incident => {
    const matches = String(incident.checkpoint || "") === checkpoint && ["location", "schoolName", "category", "urgency", "description"].every(k => incident[k] === payload[k]);
    if (!matches) return reject(res, "Report ID already used for different details.", 409);
    return res.json({ success: true, incident, duplicate: true });
  };
  if (existing) return respondExisting(existing);
  if (checkpoint && !(await HikeCheckpoint.exists({ _id: checkpoint }))) return reject(res, "Checkpoint not found; choose Other location.", 404);
  try {
    const incident = await EmergencyIncident.create({ ...key, ...payload, reporterName: String(req.user.name || "Administrator").slice(0, 200) });
    res.status(201).json({ success: true, incident });
  } catch (error) {
    if (error.code !== 11000) throw error;
    const previous = await EmergencyIncident.findOne(key);
    if (!previous) return reject(res, "Retry the same report.", 503);
    return respondExisting(previous);
  }
}));

router.patch("/incidents/:id/acknowledge", mainAdminOnly, run(async (req, res) => {
  if (!validId(req.params.id)) return reject(res, "Invalid report ID.");
  const incident = await EmergencyIncident.findOneAndUpdate({ _id: req.params.id, status: "Open" },
    { $set: { status: "Acknowledged", acknowledgedAt: new Date(), acknowledgedBy: req.user._id } }, { new: true, runValidators: true });
  if (!incident) return reject(res, "Report already changed or not found. Refresh the list.", 409);
  res.json({ success: true, incident });
}));

router.patch("/incidents/:id/resolve", mainAdminOnly, run(async (req, res) => {
  if (!validId(req.params.id)) return reject(res, "Invalid report ID.");
  const resolution = clean(req.body?.resolution);
  if (!resolution || resolution.length > 1000) return reject(res, "Describe the action taken (1–1000 characters).");
  const incident = await EmergencyIncident.findOneAndUpdate({ _id: req.params.id, status: "Acknowledged" },
    { $set: { status: "Resolved", resolution, resolvedAt: new Date(), resolvedBy: req.user._id } }, { new: true, runValidators: true });
  if (!incident) return reject(res, "Acknowledge this report first or refresh the list.", 409);
  res.json({ success: true, incident });
}));
export default router;
