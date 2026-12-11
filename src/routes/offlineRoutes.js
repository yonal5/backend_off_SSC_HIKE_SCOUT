import { Router } from "express";

import {
  protect,
  adminOnly,
  allowAdminTypes
} from "../middleware/auth.js";

import {
  referenceData,
  syncScore
} from "../controllers/offlineController.js";

const router = Router();

router.use(
  protect,
  adminOnly,
  allowAdminTypes("checkpoint")
);

router.get(
  "/reference",
  referenceData
);

router.post(
  "/scores",
  syncScore
);

export default router;