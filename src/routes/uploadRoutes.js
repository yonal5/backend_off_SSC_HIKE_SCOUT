import { Router } from "express";
import multer from "multer";
import { protect } from "../middleware/auth.js";
import { uploadFile } from "../controllers/uploadController.js";
const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
router.post("/", protect, upload.single("file"), uploadFile);
export default router;
