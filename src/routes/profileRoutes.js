import { Router } from "express";
import { protect } from "../middleware/auth.js";
import { getMyProfile, updateMyProfile } from "../controllers/profileController.js";
import { listMyParticipants, createMyParticipant, updateMyParticipant, deleteMyParticipant } from "../controllers/participantController.js";

const router = Router();
router.use(protect);
router.get("/me", getMyProfile);
router.put("/me", updateMyProfile);
router.get("/participants", listMyParticipants);
router.post("/participants", createMyParticipant);
router.patch("/participants/:id", updateMyParticipant);
router.delete("/participants/:id", deleteMyParticipant);
export default router;
