import express from 'express';
import HikeCheckpoint from '../models/HikeCheckpoint.js';
import HikeMapPoint from '../models/HikeMapPoint.js';
import { protect, adminOnly, mainAdminOnly } from '../middleware/auth.js';
import { coordinates, supportDetails } from '../services/hikeMapRules.js';

const router = express.Router();
const wrap = fn => (req,res,next) => Promise.resolve(fn(req,res,next)).catch(next);
const objectId = /^[a-f0-9]{24}$/i;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
router.use(protect, adminOnly, mainAdminOnly);
router.use((_req,res,next) => { res.set('Cache-Control','no-store'); next(); });

router.get('/points', wrap(async (_req,res) => {
  const points = await HikeMapPoint.find().select('-updatedBy -__v').lean();
  res.json({points});
}));

router.put('/checkpoints/:id', wrap(async (req,res) => {
  const id = req.params.id.toLowerCase();
  if (!objectId.test(id)) return res.status(400).json({message:'Invalid checkpoint ID.'});
  const point = await HikeCheckpoint.findOne({_id:id,isActive:true}).select('_id');
  if (!point) return res.status(404).json({message:'Active checkpoint not found.'});
  const position = coordinates(req.body);
  const saved = await HikeMapPoint.findOneAndUpdate({_id:`checkpoint:${id}`}, {$set:{kind:'checkpoint',checkpoint:point._id,...position,updatedBy:req.user._id}}, {upsert:true,new:true,runValidators:true,setDefaultsOnInsert:true});
  res.json({point:saved});
}));

router.delete('/checkpoints/:id', wrap(async (req,res) => {
  const id = req.params.id.toLowerCase();
  if (!objectId.test(id)) return res.status(400).json({message:'Invalid checkpoint ID.'});
  await HikeMapPoint.deleteOne({_id:`checkpoint:${id}`,kind:'checkpoint'});
  res.json({success:true});
}));

// The client chooses a UUID once; retries update the same support point.
router.put('/support/:id', wrap(async (req,res) => {
  const id = req.params.id.toLowerCase();
  if (!uuid.test(id)) return res.status(400).json({message:'Invalid support point ID.'});
  const data = supportDetails(req.body);
  const saved = await HikeMapPoint.findOneAndUpdate({_id:`support:${id}`}, {$set:{...data,checkpoint:null,updatedBy:req.user._id}}, {upsert:true,new:true,runValidators:true,setDefaultsOnInsert:true});
  res.json({point:saved});
}));
router.delete('/support/:id', wrap(async (req,res) => {
  const id = req.params.id.toLowerCase();
  if (!uuid.test(id)) return res.status(400).json({message:'Invalid support point ID.'});
  await HikeMapPoint.deleteOne({_id:`support:${id}`,kind:{$in:['medical','assistance','water']}});
  res.json({success:true});
}));
export default router;
