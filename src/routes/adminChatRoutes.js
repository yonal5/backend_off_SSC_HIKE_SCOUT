import { Router } from "express";
import mongoose from "mongoose";
import rateLimit from "express-rate-limit";
import User from "../models/User.js";
import AdminChatMessage from "../models/AdminChatMessage.js";
import { protect, adminOnly } from "../middleware/auth.js";
import { departments, isChatAdmin, isId, isPeer, conversationFilter, validateMessage } from "../services/adminChatRules.js";

const router = Router();
const run = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const objectId = value => new mongoose.Types.ObjectId(value);
const fields = "sender senderName senderDepartment recipient text createdAt";
const activeAdmins = { role: "admin", adminType: { $in: departments }, isActive: { $ne: false } };
const scope = (req, peer) => conversationFilter(req.user._id, peer === "all" ? peer : objectId(peer));
const unseen = owner => ({ sender: { $ne: owner }, readBy: { $ne: owner } });
const serialize = message => ({ _id: message._id, sender: message.sender, senderName: message.senderName, senderDepartment: message.senderDepartment, recipient: message.recipient, text: message.text, createdAt: message.createdAt });

router.use(protect, adminOnly, (req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (!isChatAdmin(req.user)) return res.status(403).json({ message: "Department administrator access required." });
  next();
});
router.use(rateLimit({ windowMs: 60000, limit: 180, keyGenerator: req => String(req.user._id), standardHeaders: true, legacyHeaders: false }));

// Only directory names and departments; no emails or school records.
router.get("/contacts", run(async (req, res) => {
  const owner = req.user._id;
  const [contacts, counts] = await Promise.all([
    User.find({ ...activeAdmins, _id: { $ne: owner } }).select("name adminType").sort({ name: 1 }).lean(),
    AdminChatMessage.aggregate([
      { $match: { ...unseen(owner), $or: [{ recipient: null }, { recipient: owner }] } },
      { $group: { _id: { $cond: [{ $eq: ["$recipient", null] }, "all", { $toString: "$sender" }] }, count: { $sum: 1 } } }
    ])
  ]);
  res.json({ contacts, unread: Object.fromEntries(counts.map(row => [row._id, row.count])) });
}));

router.get("/messages", run(async (req, res) => {
  const { peer, before } = req.query;
  if (!isPeer(peer) || (before !== undefined && !isId(before))) return res.status(400).json({ message: "Invalid conversation or cursor." });
  const filter = scope(req, peer);
  if (before) filter._id = { $lt: objectId(before) };
  const rows = await AdminChatMessage.find(filter).select(fields).sort({ _id: -1 }).limit(101).lean();
  const hasMore = rows.length > 100;
  res.json({ messages: rows.slice(0, 100).reverse(), hasMore });
}));

router.post("/messages", rateLimit({ windowMs: 60000, limit: 30, keyGenerator: req => String(req.user._id), standardHeaders: true, legacyHeaders: false }), run(async (req, res) => {
  const input = validateMessage(req.body);
  if (!input) return res.status(400).json({ message: "Enter a message of 1–2000 characters and a valid recipient." });
  const owner = req.user._id;
  if (input.peer.toLowerCase() === String(owner)) return res.status(400).json({ message: "Choose another administrator." });
  const recipient = input.peer === "all" ? null : objectId(input.peer);
  const key = { sender: owner, clientId: input.clientId };
  const same = row => String(row.recipient) === String(recipient) && row.text === input.text;
  let message = await AdminChatMessage.findOne(key);
  if (message) return same(message) ? res.json({ message: serialize(message) }) : res.status(409).json({ message: "Message ID already used." });
  if (recipient && !(await User.exists({ ...activeAdmins, _id: recipient }))) return res.status(404).json({ message: "Administrator unavailable." });
  try {
    message = await AdminChatMessage.create({ ...key, recipient, text: input.text, senderName: req.user.name, senderDepartment: req.user.adminType, readBy: [owner] });
    return res.status(201).json({ message: serialize(message) });
  } catch (error) {
    if (error.code !== 11000) throw error;
    message = await AdminChatMessage.findOne(key);
    if (!message || !same(message)) return res.status(409).json({ message: "Message ID already used." });
    return res.json({ message: serialize(message) });
  }
}));

// Acknowledge only received IDs in this user's selected conversation.
router.post("/read", run(async (req, res) => {
  const { peer, ids } = req.body || {};
  if (!isPeer(peer) || !Array.isArray(ids) || ids.length > 100 || !ids.every(isId)) return res.status(400).json({ message: "Invalid read acknowledgement." });
  if (ids.length) await AdminChatMessage.updateMany({ $and: [scope(req, peer), unseen(req.user._id), { _id: { $in: ids.map(objectId) } }] }, { $addToSet: { readBy: req.user._id } });
  res.json({ ok: true });
}));
export default router;
