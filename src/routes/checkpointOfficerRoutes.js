import { Router } from "express";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import HikeCheckpoint from "../models/HikeCheckpoint.js";
import { protect, mainAdminOnly } from "../middleware/auth.js";

const router = Router();
const run = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const clean = v => typeof v === "string" ? v.trim() : "";
const validId = v => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
const scope = { role: "admin", adminType: "checkpointOfficer" };
const fields = "name email isActive assignedCheckpoint createdAt updatedAt";
router.use(protect, mainAdminOnly);
router.use((_req,res,next) => { res.set("Cache-Control", "no-store"); next(); });

router.get("/",run(async (_req,res) => {
  const [officers,checkpoints] = await Promise.all([
    User.find(scope).select(fields).sort({name:1}).lean(),
    HikeCheckpoint.find().select("name code kind isActive order").sort({order:1}).lean()
  ]);
  res.json({officers,checkpoints});
}));

async function validate(body, creating) {
  const name = clean(body.name), email = clean(body.email).toLowerCase();
  const password = body.password;
  const assignedCheckpoint = body.assignedCheckpoint;
  if (!name || name.length > 100 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return {error:"Enter a valid name and email."};
  if ((creating || password !== undefined && password !== "") && (typeof password !== "string" || password.length < 12 || Buffer.byteLength(password,"utf8") > 72)) return {error:"Use a password of at least 12 characters and at most 72 UTF-8 bytes."};
  if (typeof body.isActive !== "boolean") return {error:"Select an account status."};
  if (!validId(assignedCheckpoint) || !(await HikeCheckpoint.exists({_id:assignedCheckpoint,isActive:true}))) return {error:"Select an active checkpoint."};
  const update = {name,email,assignedCheckpoint,isActive:body.isActive};
  if (password) update.passwordHash = await bcrypt.hash(password,12);
  return {update};
}
router.post("/",run(async (req,res) => {
  const {error,update} = await validate(req.body || {},true);
  if(error) return res.status(400).json({message:error});
  try {
    const officer = await User.create({...update,...scope});
    res.status(201).json({message:"Officer created.",id:officer._id});
  } catch(e) { if(e.code===11000) return res.status(409).json({message:"Email already in use."}); throw e; }
}));
router.patch("/:id",run(async (req,res) => {
  if(!validId(req.params.id)) return res.status(400).json({message:"Invalid officer ID."});
  const {error,update} = await validate(req.body || {},false);
  if(error) return res.status(400).json({message:error});
  try {
    const officer = await User.findOneAndUpdate({_id:req.params.id,...scope},{$set:update},{new:true,runValidators:true}).select(fields);
    if(!officer) return res.status(404).json({message:"Officer not found."});
    res.json({message:"Officer updated.",officer});
  } catch(e) { if(e.code===11000) return res.status(409).json({message:"Email already in use."}); throw e; }
}));
// Disable even if the assigned checkpoint is no longer active. Preserve scan history.
router.post("/:id/disable",run(async(req,res)=>{
  if(!validId(req.params.id)) return res.status(400).json({message:"Invalid officer ID."});
  const result=await User.updateOne({_id:req.params.id,...scope},{$set:{isActive:false}});
  if(!result.matchedCount) return res.status(404).json({message:"Officer not found."});
  res.json({message:"Officer disabled."});
}));
export default router;
