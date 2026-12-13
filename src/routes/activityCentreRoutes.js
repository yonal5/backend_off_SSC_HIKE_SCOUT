import { Router } from "express";
import { protect, mainAdminOnly } from "../middleware/auth.js";
import AdminActivity from "../models/AdminActivity.js";
import HikeScan from "../models/HikeScan.js";
import QRPass from "../models/QRPass.js";

const router = Router();
const LIMIT = 250;
const sources = ["all", "admin", "scan", "qr"];
const id = value => String(value?._id || value || "");
const name = value => value?.name || "";
const actor = value => ({ actor: name(value) || "Unknown / deleted account", actorId: id(value) });

router.use(protect, mainAdminOnly);
router.use((_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

function dateBound(value, end = false) {
  if (value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date.");
  const d = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== value) throw new Error("Invalid date.");
  // Sri Lanka calendar dates; end bound is exclusive.
  return new Date(d.getTime() - 330 * 60000 + (end ? 86400000 : 0));
}

router.get("/", async (req, res, next) => {
  const source = req.query.source ?? "all";
  let start, end;
  try {
    if (!sources.includes(source)) throw new Error("Invalid source.");
    start = dateBound(req.query.from);
    end = dateBound(req.query.to, true);
    if (start && end && start >= end) throw new Error("End date must not precede start date.");
  } catch (error) {
    return res.status(400).json({ message: error.message });
  }
  const range = field => ({ [field]: { $type: "date", ...(start ? { $gte: start } : {}), ...(end ? { $lt: end } : {}) } });
  const read = (model, field, select, populate) => {
    let q = model.find(range(field)).select(select).sort({ [field]: -1, _id: -1 }).limit(LIMIT + 1);
    for (const [path, fields] of populate) q = q.populate(path, fields);
    return q.lean();
  };
  try {
    const [admin, scans, issued, revoked] = await Promise.all([
      source === "all" || source === "admin" ? read(AdminActivity, "createdAt", "admin action entityType entityId createdAt", [["admin", "name"]]) : [],
      source === "all" || source === "scan" ? read(HikeScan, "createdAt", "school checkpoint direction scannedAt timeSource scannedBy createdAt", [["school", "schoolName"], ["checkpoint", "name code"], ["scannedBy", "name"]]) : [],
      source === "all" || source === "qr" ? read(QRPass, "issuedAt", "school issuedBy issuedAt", [["school", "schoolName"], ["issuedBy", "name"]]) : [],
      source === "all" || source === "qr" ? read(QRPass, "revokedAt", "school revokedAt", [["school", "schoolName"]]) : []
    ]);
    const rows = [
      ...admin.map(a => ({ id: `admin:${a._id}`, source: "admin", time: a.createdAt, ...actor(a.admin), action: a.action, entity: a.entityType, reference: a.entityId, detail: "Recorded administrative action" })),
      ...scans.map(s => ({ id: `scan:${s._id}`, source: "scan", time: s.createdAt, ...actor(s.scannedBy), action: s.direction === "departure" ? "Checkpoint departure" : "Checkpoint arrival", entity: "Hike scan", reference: id(s._id), detail: `${s.school?.schoolName || "Unknown school"} · ${s.checkpoint?.name || "Unknown checkpoint"}`, scannedAt: s.scannedAt, timeSource: s.timeSource || "unknown" })),
      ...issued.map(p => ({ id: `issued:${p._id}`, source: "qr", time: p.issuedAt, ...actor(p.issuedBy), action: "QR pass issued (latest retained)", entity: "QR pass", reference: id(p._id), detail: p.school?.schoolName || "Unknown school" })),
      ...revoked.map(p => ({ id: `revoked:${p._id}`, source: "qr", time: p.revokedAt, actor: "Not recorded", actorId: "", action: "QR pass revoked (latest retained)", entity: "QR pass", reference: id(p._id), detail: p.school?.schoolName || "Unknown school" }))
    ];
    rows.sort((a, b) => new Date(b.time) - new Date(a.time) || b.id.localeCompare(a.id));
    res.json({ records: rows.slice(0, LIMIT), truncated: rows.length > LIMIT, limit: LIMIT, generatedAt: new Date().toISOString() });
  } catch (error) { next(error); }
});

export default router;
