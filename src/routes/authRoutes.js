
import { Router } from "express";

import {
  register,
  login,
  me
} from "../controllers/authController.js";

import { protect } from "../middleware/auth.js";

import {
  requireRegistrationOpen
} from "./phase2Routes.js";

const router = Router();

// ========================================
// SCHOOL REGISTRATION
// ========================================

router.post(
  "/register",
  requireRegistrationOpen,
  register
);

// ========================================
// LOGIN
// ========================================

router.post(
  "/login",
  login
);

// ========================================
// CURRENT USER
// ========================================

router.get(
  "/me",
  protect,
  me
);

export default router;
