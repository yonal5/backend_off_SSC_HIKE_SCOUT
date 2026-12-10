import { Router } from "express";
import { protect, adminOnly, mainAdminOnly } from "../middleware/auth.js";
import {
  getPublicKey,
  subscribeDevice,
  unsubscribeDevice,
  getMyNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  sendAnnouncement
} from "../controllers/notificationController.js";

const router = Router();

router.get("/public-key", getPublicKey);
router.use(protect);
router.get("/me", getMyNotifications);
router.post("/subscribe", subscribeDevice);
router.delete("/subscribe", unsubscribeDevice);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:id/read", markNotificationRead);
router.post("/send", adminOnly, mainAdminOnly, sendAnnouncement);

export default router;
