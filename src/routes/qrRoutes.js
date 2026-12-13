
import express from "express";

import {
  protect,
  adminOnly,
  allowAdminTypes
} from "../middleware/auth.js";

import {
  listQRPasses,
  issueQRPass,
  revokeQRPass,
  issueAllQRPasses
} from "../controllers/qrController.js";

const router = express.Router();

// MAIN AND REGISTRATION ADMIN ONLY

router.use(
  protect,
  adminOnly,
  allowAdminTypes("registration")
);

// PREVENT QR TOKEN CACHING

router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

// GET ALL SCHOOL QR PASSES

router.get("/passes", listQRPasses);

// GENERATE ALL ELIGIBLE PASSES

router.post(
  "/passes/issue-all",
  issueAllQRPasses
);

// GENERATE INDIVIDUAL PASS

router.post(
  "/passes/:schoolId/issue",
  issueQRPass
);

// REVOKE PASS

router.delete(
  "/passes/:schoolId",
  revokeQRPass
);

export default router;
