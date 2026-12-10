import webpush from "web-push";
import mongoose from "mongoose";
import Notification from "../models/Notification.js";
import PushSubscription from "../models/PushSubscription.js";
import User from "../models/User.js";
import ScoutProfile from "../models/ScoutProfile.js";

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

function configurePush() {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY || !VAPID_SUBJECT) return false;
  webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);
  return true;
}

export const getPublicKey = (_req, res) => {
  res.json({ publicKey: process.env.VAPID_PUBLIC_KEY || "" });
};

export const subscribeDevice = asyncHandler(async (req, res) => {
  const subscription = req.body?.subscription || req.body;
  if (!subscription?.endpoint || !subscription?.keys?.p256dh || !subscription?.keys?.auth) {
    return res.status(400).json({ message: "A valid browser push subscription is required." });
  }

  await PushSubscription.findOneAndUpdate(
    { endpoint: subscription.endpoint },
    {
      $set: {
        user: req.user._id,
        endpoint: subscription.endpoint,
        expirationTime: subscription.expirationTime || null,
        keys: subscription.keys,
        userAgent: String(req.headers["user-agent"] || "").slice(0, 500),
        deviceLabel: String(req.body?.deviceLabel || "This device").slice(0, 80)
      }
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  res.status(201).json({ message: "This device is now subscribed to push notifications." });
});

export const unsubscribeDevice = asyncHandler(async (req, res) => {
  const endpoint = req.body?.endpoint;
  if (!endpoint) return res.status(400).json({ message: "Subscription endpoint is required." });
  await PushSubscription.deleteOne({ user: req.user._id, endpoint });
  res.json({ message: "This device has been unsubscribed." });
});

export const getMyNotifications = asyncHandler(async (req, res) => {
  const [notifications, unreadCount, devices] = await Promise.all([
    Notification.find({ recipient: req.user._id }).sort({ createdAt: -1 }).limit(100).lean(),
    Notification.countDocuments({ recipient: req.user._id, readAt: null }),
    PushSubscription.countDocuments({ user: req.user._id })
  ]);
  res.json({ notifications, unreadCount, subscribedDevices: devices });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: "Invalid notification ID." });
  }
  const notification = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id, readAt: null },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notification) return res.status(404).json({ message: "Notification not found." });
  res.json({ notification });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user._id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  res.json({ message: "All notifications marked as read." });
});

async function resolveRecipients({ audience, schoolProfileId, department }) {
  if (audience === "all-schools") {
    const profiles = await ScoutProfile.find().select("user").lean();
    return [...new Set(profiles.map(p => String(p.user)).filter(Boolean))];
  }
  if (audience === "specific-school") {
    if (!mongoose.Types.ObjectId.isValid(schoolProfileId || "")) return null;
    const profile = await ScoutProfile.findById(schoolProfileId).select("user").lean();
    return profile?.user ? [String(profile.user)] : null;
  }
  if (audience === "all-admins") {
    const admins = await User.find({ role: "admin", isActive: { $ne: false } }).select("_id").lean();
    return admins.map(u => String(u._id));
  }
  if (audience === "department") {
    if (!["registration", "event", "checkpoint", "main"].includes(department)) return null;
    const admins = await User.find({
      role: "admin",
      adminType: department,
      isActive: { $ne: false }
    }).select("_id").lean();
    return admins.map(u => String(u._id));
  }
  if (audience === "everyone") {
    const users = await User.find({ isActive: { $ne: false } }).select("_id").lean();
    return users.map(u => String(u._id));
  }
  return null;
}

export const sendAnnouncement = asyncHandler(async (req, res) => {
  const title = String(req.body.title || "").trim();
  const message = String(req.body.message || "").trim();
  const priority = ["normal", "important", "urgent"].includes(req.body.priority)
    ? req.body.priority : "normal";
  const audience = String(req.body.audience || "all-schools");
  const url = String(req.body.url || "").trim().slice(0, 500);

  if (!title || !message) return res.status(400).json({ message: "Title and message are required." });
  if (title.length > 120 || message.length > 2000) {
    return res.status(400).json({ message: "Title or message is too long." });
  }

  const recipientIds = await resolveRecipients({
    audience,
    schoolProfileId: req.body.schoolProfileId,
    department: req.body.department
  });
  if (!recipientIds) return res.status(400).json({ message: "Choose a valid notification audience." });
  if (!recipientIds.length) return res.status(400).json({ message: "There are no active recipients in this audience." });

  const records = await Notification.insertMany(recipientIds.map(recipient => ({
    recipient,
    sender: req.user._id,
    title,
    message,
    priority,
    url
  })));

  let pushSent = 0;
  let pushFailed = 0;
  if (configurePush()) {
    const subscriptions = await PushSubscription.find({ user: { $in: recipientIds } }).lean();
    const payload = JSON.stringify({
      title,
      body: message,
      priority,
      url: url || "/",
      tag: "scout-hike-" + Date.now()
    });

    const outcomes = await Promise.allSettled(subscriptions.map(async item => {
      try {
        await webpush.sendNotification({
          endpoint: item.endpoint,
          expirationTime: item.expirationTime,
          keys: item.keys
        }, payload, { TTL: 60 * 60 * 24 });
        pushSent += 1;
      } catch (error) {
        pushFailed += 1;
        if (error.statusCode === 404 || error.statusCode === 410) {
          await PushSubscription.deleteOne({ _id: item._id });
        }
      }
    }));
  }

  res.status(201).json({
    message: "Announcement sent.",
    recipientCount: records.length,
    pushSent,
    pushFailed,
    pushConfigured: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT)
  });
});
