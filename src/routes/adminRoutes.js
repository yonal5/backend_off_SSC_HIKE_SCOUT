import { Router } from "express";
import {
  protect,
  adminOnly,
  allowAdminTypes,
  mainAdminOnly
} from "../middleware/auth.js";
import {
  listAdminAccounts,
  saveAdminAccount
} from "../controllers/adminAccountController.js";
import {
  dashboard,
  listClients,
  createClient,
  updateClient,
  setClientActive,
  deleteClient,

  listParticipants,
  createParticipant,
  updateParticipant,
  deleteParticipant,

  listEvents,
  createEvent,
  updateEvent,
  deleteEvent,

  listScores,
  createScore,
  updateScore,
  deleteScore,

  listCertificates,
  createCertificate,
  updateCertificate,
  deleteCertificate,

  leaderboard,
  activityLog,
  exportData
} from "../controllers/adminController.js";

const router = Router();

router.use(protect, adminOnly);

// Main dashboard and system-wide reports
router.get("/dashboard", mainAdminOnly, dashboard);
router.get("/activity", mainAdminOnly, activityLog);
router.get("/export", mainAdminOnly, exportData);

// Registration Centre
router.get(
  "/clients",
  allowAdminTypes("registration"),
  listClients
);

router.post(
  "/clients",
  allowAdminTypes("registration"),
  createClient
);

router.patch(
  "/clients/:id",
  allowAdminTypes("registration"),
  updateClient
);

router.patch(
  "/users/:userId/active",
  allowAdminTypes("registration"),
  setClientActive
);

router.delete(
  "/clients/:id",
  allowAdminTypes("registration"),
  deleteClient
);

router.get(
  "/participants",
  allowAdminTypes("registration", "event"),
  listParticipants
);

router.post(
  "/participants",
  allowAdminTypes("registration"),
  createParticipant
);

router.patch(
  "/participants/:id",
  allowAdminTypes("registration"),
  updateParticipant
);

router.delete(
  "/participants/:id",
  allowAdminTypes("registration"),
  deleteParticipant
);

// Event Organisers
router.get(
  "/events",
  allowAdminTypes("event"),
  listEvents
);

router.post(
  "/events",
  allowAdminTypes("event"),
  createEvent
);

router.patch(
  "/events/:id",
  allowAdminTypes("event"),
  updateEvent
);

router.delete(
  "/events/:id",
  allowAdminTypes("event"),
  deleteEvent
);

// Checkpoint Assessors
router.get(
  "/scores",
  allowAdminTypes("checkpoint"),
  listScores
);

router.post(
  "/scores",
  allowAdminTypes("checkpoint"),
  createScore
);

router.patch(
  "/scores/:id",
  allowAdminTypes("checkpoint"),
  updateScore
);

router.delete(
  "/scores/:id",
  allowAdminTypes("checkpoint"),
  deleteScore
);

router.get(
  "/leaderboard",
  allowAdminTypes("checkpoint", "event"),
  leaderboard
);

// Certificates remain Main Admin controlled
router.get("/certificates", mainAdminOnly, listCertificates);
router.post("/certificates", mainAdminOnly, createCertificate);
router.patch("/certificates/:id", mainAdminOnly, updateCertificate);
router.delete("/certificates/:id", mainAdminOnly, deleteCertificate);
router.get(
  "/accounts",
  mainAdminOnly,
  listAdminAccounts
);

router.put(
  "/accounts/:adminType",
  mainAdminOnly,
  saveAdminAccount
);
export default router;