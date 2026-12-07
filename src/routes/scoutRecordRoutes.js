
import { Router } from "express";
import { protect } from "../middleware/auth.js";

import {
  getMyScoutRecords,
  createScoutRecord,
  deleteScoutRecord
} from "../controllers/scoutRecordController.js";

const router = Router();

router.use(protect);

router.get("/me", getMyScoutRecords);
router.post("/", createScoutRecord);
router.delete("/:id", deleteScoutRecord);

export default router;
