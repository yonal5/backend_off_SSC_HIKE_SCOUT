
import "dotenv/config";
import dns from "node:dns";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

// ========================================
// DATABASE CONNECTION
// ========================================

import connectDB from "./config/db.js";

// ========================================
// EXISTING ROUTES
// ========================================

import authRoutes from "./src/routes/authRoutes.js";
import translationRoutes from "./src/routes/translationRoutes.js";
import profileRoutes from "./src/routes/profileRoutes.js";
import participantRoutes from "./src/routes/participantRoutes.js";
import scoutRecordRoutes from "./src/routes/scoutRecordRoutes.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import uploadRoutes from "./src/routes/uploadRoutes.js";
import notificationRoutes from "./src/routes/notificationRoutes.js";

// ========================================
// ADMIN CHAT
// ========================================

import adminChatRoutes from "./src/routes/adminChatRoutes.js";
import AdminChatMessage from "./src/models/AdminChatMessage.js";

// ========================================
// ADVANCED ACTIVITY LOGS
// ========================================

import activityCentreRoutes from "./src/routes/activityCentreRoutes.js";

// ========================================
// OFFLINE SYSTEM
// ========================================

import offlineRoutes from "./src/routes/offlineRoutes.js";
import OfflineReceipt from "./src/models/OfflineReceipt.js";

// ========================================
// QR PASS SYSTEM
// ========================================

import qrRoutes from "./src/routes/qrRoutes.js";
import QRPass from "./src/models/QRPass.js";

// ========================================
// HIKE SCANNER SYSTEM
// ========================================

import hikeRoutes from "./src/routes/hikeRoutes.js";
import HikeCheckpoint from "./src/models/HikeCheckpoint.js";
import HikeScan from "./src/models/HikeScan.js";

// ========================================
// EMERGENCY SOS SYSTEM
// ========================================

import emergencyRoutes from "./src/routes/emergencyRoutes.js";
import EmergencyIncident from "./src/models/EmergencyIncident.js";

// ========================================
// INTERACTIVE HIKE MAP
// ========================================

import hikeMapRoutes from "./src/routes/hikeMapRoutes.js";

// ========================================
// PHASE 2 — FIVE NEW FEATURES
// ========================================

import phase2Routes from "./src/routes/phase2Routes.js";

// ========================================
// DNS CONFIGURATION
// ========================================

dns.setServers([
  "8.8.8.8",
  "8.8.4.4"
]);

// ========================================
// EXPRESS APPLICATION
// ========================================

const app = express();

if (process.env.RENDER === "true") {
  app.set("trust proxy", 1);
}

app.disable("x-powered-by");

app.use(helmet());

// ========================================
// CORS CONFIGURATION
// ========================================

const allowedOrigins = [
  ...new Set([
    "http://localhost:5173",
    "http://127.0.0.1:5173",

    ...(process.env.CLIENT_ORIGIN || "")
      .split(",")
      .map(origin =>
        origin.trim().replace(/\/+$/, "")
      )
      .filter(Boolean)
  ])
];

console.log(
  "Allowed frontend origins:",
  allowedOrigins
);

app.use(
  cors({
    origin(origin, callback) {
      const normalizedOrigin =
        origin?.replace(/\/+$/, "");

      if (
        !origin ||
        allowedOrigins.includes(normalizedOrigin)
      ) {
        return callback(null, true);
      }

      console.warn(
        "BLOCKED FRONTEND ORIGIN:",
        origin
      );

      const error = new Error(
        "Origin not allowed by CORS"
      );

      error.status = 403;

      return callback(error);
    }
  })
);

// ========================================
// REQUEST BODY PARSER
// ========================================

app.use(
  express.json({
    limit: "2mb"
  })
);

// ========================================
// AUTHENTICATION RATE LIMIT
// ========================================

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,

  limit: 100,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    message:
      "Too many authentication requests. Please try again later."
  }
});

// ========================================
// AUTHENTICATION
// ========================================

app.use(
  "/api/auth",
  authLimiter,
  authRoutes
);

// ========================================
// SCHOOL REGISTRATION
// ========================================

app.use("/api/profile", profileRoutes);

app.use("/api/participants", participantRoutes);

app.use("/api/scout-records", scoutRecordRoutes);

// ========================================
// ADMINISTRATION
// ========================================

app.use("/api/admin", adminRoutes);

// ========================================
// ADMIN CHAT
// ========================================

app.use("/api/admin-chat", adminChatRoutes);

// ========================================
// ADVANCED ACTIVITY LOGS
// ========================================

app.use("/api/activity-centre", activityCentreRoutes);

// ========================================
// FILE UPLOADS
// ========================================

app.use("/api/uploads", uploadRoutes);

// ========================================
// NOTIFICATIONS
// ========================================

app.use("/api/notifications", notificationRoutes);

// ========================================
// OFFLINE SYNCHRONISATION
// ========================================

app.use("/api/offline", offlineRoutes);

// ========================================
// QR PASS MANAGEMENT
// ========================================

app.use("/api/qr", qrRoutes);

// ========================================
// HIKE SCANNER
// ========================================

app.use("/api/hike", hikeRoutes);

// ========================================
// EMERGENCY SOS
// ========================================

app.use("/api/emergency", emergencyRoutes);

// ========================================
// INTERACTIVE HIKE ROUTE MAP
// ========================================

app.use("/api/hike-map", hikeMapRoutes);

// ========================================
// PHASE 2 FEATURES
// ========================================

// Registration Checklist
// Live Event Schedule
// Printable Registration Pack
// Staff Duty Roster
// Event Settings Centre

app.use("/api/phase2", phase2Routes);

// ========================================
// ROOT ENDPOINT
// ========================================

app.get("/", (_req, res) => {
  res.json({
    status: "online",
    service: "GLGMCT Scout Hike API",
    message: "Make it count."
  });
});

// ========================================
// HEALTH CHECK
// ========================================

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "scout-hike-api"
  });
});

// ========================================
// UNKNOWN API ROUTES
// ========================================

app.use("/api/translate", translationRoutes);

app.use("/api", (_req, res) => {
  res.status(404).json({
    message: "API endpoint not found."
  });
});

// ========================================
// GLOBAL ERROR HANDLER
// ========================================

app.use((err, _req, res, next) => {
  console.error("SERVER ERROR:", err);

  if (res.headersSent) {
    return next(err);
  }

  const status =
    Number.isInteger(err.status) &&
    err.status >= 400 &&
    err.status <= 599
      ? err.status
      : 500;

  const message =
    status >= 500 &&
    process.env.NODE_ENV === "production"
      ? "An internal server error occurred."
      : err.message || "Server error";

  res.status(status).json({
    message
  });
});

// ========================================
// SERVER PORT
// ========================================

const PORT = process.env.PORT || 5000;

// ========================================
// DATABASE INDEX INITIALISATION
// ========================================

async function initialiseIndexes() {
  console.log(
    "Initialising database indexes..."
  );

  await Promise.all([
    OfflineReceipt.createIndexes(),

    QRPass.createIndexes(),

    HikeCheckpoint.createIndexes(),

    HikeScan.createIndexes(),

    EmergencyIncident.createIndexes(),

    AdminChatMessage.createIndexes()
  ]);

  console.log(
    "Database indexes ready!"
  );
}

// ========================================
// START SERVER
// ========================================

async function startServer() {
  try {
    console.log(
      "Starting GLGMCT backend..."
    );

    await connectDB();

    await initialiseIndexes();

    app.listen(PORT, () => {
      console.log(
        "============================================"
      );

      console.log("GLGMCT BACKEND ONLINE");

      console.log(
        `Server running on port ${PORT}`
      );

      console.log(
        "============================================"
      );

      console.log("Authentication          : READY");
      console.log("School Registration     : READY");
      console.log("Administration          : READY");
      console.log("Notifications           : READY");
      console.log("Offline Sync            : READY");
      console.log("QR Pass Management      : READY");
      console.log("Hike Scanner            : READY");
      console.log("Emergency SOS           : READY");
      console.log("Hike Route Map          : READY");
      console.log("Admin Chat              : READY");
      console.log("Advanced Activity Logs  : READY");

      console.log(
        "============== PHASE 2 ====================="
      );

      console.log("Registration Checklist  : READY");
      console.log("Live Event Schedule     : READY");
      console.log("Registration Pack       : READY");
      console.log("Staff Duty Roster       : READY");
      console.log("Event Settings Centre   : READY");

      console.log(
        "============================================"
      );
    });

  } catch (error) {
    console.error(
      "Server startup failed:",
      error.message
    );

    process.exit(1);
  }
}

startServer();
