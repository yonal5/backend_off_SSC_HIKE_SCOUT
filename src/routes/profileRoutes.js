
import { Router } from "express";
import { protect } from "../middleware/auth.js";

import {
  getMyProfile,
  updateMyProfile
} from "../controllers/profileController.js";

const router = Router();

router.use(protect);

router.get("/me", getMyProfile);
router.put("/me", updateMyProfile);

export default router;
