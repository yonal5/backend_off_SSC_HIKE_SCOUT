import dns from "node:dns";
import hikeRoutes from "./src/routes/hikeRoutes.js";
import HikeCheckpoint from "./src/models/HikeCheckpoint.js";
import HikeScan from "./src/models/HikeScan.js";
dns.setServers(["8.8.8.8", "8.8.4.4"]);
import qrRoutes from "./src/routes/qrRoutes.js";
import QRPass from "./src/models/QRPass.js";
import "dotenv/config";
import offlineRoutes from "./src/routes/offlineRoutes.js";
import OfflineReceipt from "./src/models/OfflineReceipt.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import scoutRecordRoutes from "./src/routes/scoutRecordRoutes.js";
import connectDB from "./config/db.js";
import participantRoutes from "./src/routes/participantRoutes.js";
import authRoutes from "./src/routes/authRoutes.js";
import profileRoutes from "./src/routes/profileRoutes.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import uploadRoutes from "./src/routes/uploadRoutes.js";
import notificationRoutes from "./src/routes/notificationRoutes.js";

const app = express();

app.use(helmet());




const allowedOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  ...(process.env.CLIENT_ORIGIN || "")
    .split(",")
    .map(origin => origin.trim().replace(/\/$/, ""))
    .filter(Boolean)
];

console.log("Allowed frontend origins:", allowedOrigins);

app.use(cors({
  origin(origin, callback) {
    const normalizedOrigin = origin?.replace(/\/$/, "");

    if (!origin || allowedOrigins.includes(normalizedOrigin)) {
      return callback(null, true);
    }

    console.log("BLOCKED FRONTEND ORIGIN:", origin);

    return callback(new Error("Origin not allowed by CORS"));
  }
}));
app.use(express.json({ limit: "2mb" }));

app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100
  }),
  authRoutes
);
app.use("/api/offline", offlineRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/participants", participantRoutes);
app.use("/api/scout-records", scoutRecordRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/hike", hikeRoutes);

app.get("/api/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "scout-hike-api"
  });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.message || "Server error"
  });
});

const PORT = process.env.PORT || 5000;


async function startServer() {
  try {
    await connectDB();

    await Promise.all([
      HikeCheckpoint.createIndexes(),
      HikeScan.createIndexes()
    ]);

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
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