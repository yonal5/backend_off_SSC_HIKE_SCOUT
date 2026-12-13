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

router.use(
  protect,
  adminOnly,
  allowAdminTypes("registration")
);

router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

router.get("/passes", listQRPasses);

router.post(
  "/passes/issue-all",
  issueAllQRPasses
);

router.post(
  "/passes/:schoolId/issue",
  issueQRPass
);

router.delete(
  "/passes/:schoolId",
  revokeQRPass
);

export default router;