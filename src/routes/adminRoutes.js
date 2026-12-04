import { Router } from "express";
import { protect, adminOnly } from "../middleware/auth.js";
import {
  dashboard, listClients, createClient, updateClient, setClientActive, deleteClient,
  listParticipants, createParticipant, updateParticipant, deleteParticipant,
  listEvents, createEvent, updateEvent, deleteEvent,
  listScores, createScore, updateScore, deleteScore,
  listCertificates, createCertificate, updateCertificate, deleteCertificate,
  leaderboard, activityLog, exportData
} from "../controllers/adminController.js";

const router = Router();
router.use(protect, adminOnly);

router.get("/dashboard", dashboard);
router.get("/clients", listClients);
router.post("/clients", createClient);
router.patch("/clients/:id", updateClient);
router.patch("/users/:userId/active", setClientActive);
router.delete("/clients/:id", deleteClient);

router.get("/participants", listParticipants);
router.post("/participants", createParticipant);
router.patch("/participants/:id", updateParticipant);
router.delete("/participants/:id", deleteParticipant);

router.get("/events", listEvents);
router.post("/events", createEvent);
router.patch("/events/:id", updateEvent);
router.delete("/events/:id", deleteEvent);

router.get("/scores", listScores);
router.post("/scores", createScore);
router.patch("/scores/:id", updateScore);
router.delete("/scores/:id", deleteScore);

router.get("/certificates", listCertificates);
router.post("/certificates", createCertificate);
router.patch("/certificates/:id", updateCertificate);
router.delete("/certificates/:id", deleteCertificate);

router.get("/leaderboard", leaderboard);
router.get("/activity", activityLog);
router.get("/export", exportData);

export default router;
