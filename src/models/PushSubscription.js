import mongoose from "mongoose";

const pushSubscriptionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  endpoint: { type: String, required: true, unique: true },
  expirationTime: { type: Number, default: null },
  keys: {
    p256dh: { type: String, required: true },
    auth: { type: String, required: true }
  },
  userAgent: { type: String, default: "" },
  deviceLabel: { type: String, default: "This device" }
}, { timestamps: true });

pushSubscriptionSchema.index({ user: 1, createdAt: -1 });
export default mongoose.model("PushSubscription", pushSubscriptionSchema);
