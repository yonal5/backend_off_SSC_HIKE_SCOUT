
import { Router } from "express";
import { protect } from "../middleware/auth.js";

import {
  getMyParticipants,
  syncParticipants
} from "../controllers/participantController.js";

const router = Router();

router.use(protect);

router.get("/me", getMyParticipants);
router.put("/sync", syncParticipants);

export default router;
