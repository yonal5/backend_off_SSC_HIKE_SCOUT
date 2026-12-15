import {Router} from 'express';
import {protect,allowAdminTypes,mainAdminOnly,adminOnly} from '../middleware/auth.js';
import ScoutProfile from '../models/ScoutProfile.js';
import Participant from '../models/Participant.js';
import ScoutRecord from '../models/ScoutRecord.js';
import {Phase2Settings,ScheduleEntry,DutyEntry} from '../models/Phase2.js';
import {clean,isId,dateValue,registrationState,checklist,validWindow} from '../services/phase2Rules.js';
const router=Router();
const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
const readSettings=async()=>await Phase2Settings.findById('event').lean() || {registrationOpen:true,deadline:null,eventDate:null,message:''};
const invalid=(res,message)=>res.status(400).json({message});
// Mount this on POST /auth/register before the existing controller.
export const requireRegistrationOpen=run(async(req,res,next)=>{
  if (!registrationState(await readSettings()).open) return res.status(403).json({message:'New school registration is closed. Existing accounts can still sign in.'});
  next();
});
router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.get('/public-settings',run(async(_req,res)=>res.json(registrationState(await readSettings()))));
router.use(protect);
router.get('/settings',mainAdminOnly,run(async(_req,res)=>res.json({settings:await readSettings()})));
router.put('/settings',mainAdminOnly,run(async(req,res)=>{
  const b=req.body||{};
  const deadline=b.deadline===null?null:dateValue(b.deadline), eventDate=b.eventDate===null?null:dateValue(b.eventDate);
  if(typeof b.registrationOpen!=='boolean'||(b.deadline!==null&&!deadline)||(b.eventDate!==null&&!eventDate)||typeof b.message!=='string'||b.message.length>500) return invalid(res,'Invalid registration settings or dates.');
  const settings=await Phase2Settings.findOneAndUpdate({_id:'event'},{$set:{registrationOpen:b.registrationOpen,deadline,eventDate,message:clean(b.message,500),updatedBy:req.user._id}},{upsert:true,new:true,runValidators:true});
  res.json({settings});
}));
const regAdmin=allowAdminTypes('registration');
const profileFields='schoolName schoolAddress district schoolPhone scoutGroup participantCount applicationDocuments status';
async function details(profiles){
  const ids=profiles.map(p=>p._id);
  const [people,records]=await Promise.all([Participant.find({school:{$in:ids}}).select('school fullName age gender scoutRank reviewStatus eligibilityStatus').sort({createdAt:1}).lean(),ScoutRecord.find({school:{$in:ids}}).select('school participant category').lean()]);
  const groups=new Map(ids.map(id=>[String(id),{people:[],records:[]}]));
  people.forEach(p=>groups.get(String(p.school))?.people.push(p)); records.forEach(r=>groups.get(String(r.school))?.records.push(r));
  return profiles.map(p=>{const g=groups.get(String(p._id));return {id:String(p._id),schoolName:p.schoolName,district:p.district,status:p.status,...checklist(p,g.people,g.records)};});
}
router.get('/schools',regAdmin,run(async(req,res)=>{
  const page=Number(req.query.page||1); if(!Number.isInteger(page)||page<1||page>10000)return invalid(res,'Invalid page.');
  const q=clean(req.query.q,100); const filter=q?{schoolName:{$regex:q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),$options:'i'}}:{};
  const rows=await ScoutProfile.find(filter).select(profileFields).sort({schoolName:1,_id:1}).skip((page-1)*25).limit(26).lean();
  const data=await details(rows.slice(0,25));
  // List contains summaries only; individual scout names are returned only by detail endpoint.
  res.json({schools:data.map(({scouts,...rest})=>({...rest,scoutCount:scouts.length})),hasMore:rows.length>25});
}));
router.get('/schools/:id',run(async(req,res)=>{
  const {id}=req.params; let filter;
  if(req.user.role==='client' && id==='me') filter={user:req.user._id};
  else if(req.user.role==='admin'&&['main','registration'].includes(req.user.adminType)&&isId(id)) filter={_id:id};
  else return res.status(403).json({message:'School access denied.'});
  const p=await ScoutProfile.findOne(filter).select(profileFields).lean(); if(!p)return res.status(404).json({message:'School not found.'});
  res.json({school:(await details([p]))[0]});
}));
router.get('/schedule',run(async(_req,res)=>{
  const entries=await ScheduleEntry.find().select('title venue start end status notes updatedAt').sort({start:1,_id:1}).limit(501).lean();res.json({entries:entries.slice(0,500),truncated:entries.length>500});
}));
router.get('/duties',adminOnly,run(async(_req,res)=>{
  const entries=await DutyEntry.find().select('staffName role location start end updatedAt').sort({start:1,_id:1}).limit(501).lean();res.json({entries:entries.slice(0,500),truncated:entries.length>500});
}));
const scheduleData=b=>({title:clean(b.title,140),venue:clean(b.venue,160),start:dateValue(b.start),end:dateValue(b.end),status:b.status,notes:clean(b.notes,500)});
const dutyData=b=>({staffName:clean(b.staffName,120),role:b.role,location:clean(b.location,160),start:dateValue(b.start),end:dateValue(b.end)});
function crud(path,Model,permission,parse,validate){
  const save=run(async(req,res)=>{
    const data=parse(req.body||{});if(!validWindow(data.start,data.end)||!validate(data))return invalid(res,'Complete all required fields and choose an end time after the start.');
    data.updatedBy=req.user._id;
    if(req.params.id){if(!isId(req.params.id))return invalid(res,'Invalid ID.');const entry=await Model.findByIdAndUpdate(req.params.id,{$set:data},{new:true,runValidators:true});if(!entry)return res.status(404).json({message:'Entry not found.'});return res.json({entry});}
    if(await Model.countDocuments()>=500)return res.status(409).json({message:'Maximum 500 entries. Remove unused entries first.'});
    res.status(201).json({entry:await Model.create(data)});
  });
  router.post(path,permission,save);router.put(path+'/:id',permission,save);
  router.delete(path+'/:id',permission,run(async(req,res)=>{if(!isId(req.params.id))return invalid(res,'Invalid ID.');if(!await Model.findByIdAndDelete(req.params.id))return res.status(404).json({message:'Entry not found.'});res.json({ok:true});}));
}
crud('/schedule',ScheduleEntry,allowAdminTypes('event'),scheduleData,d=>Boolean(d.title)&&['Scheduled','Delayed','In progress','Completed','Cancelled'].includes(d.status));
crud('/duties',DutyEntry,mainAdminOnly,dutyData,d=>Boolean(d.staffName&&d.location)&&['Registration','Event','Checkpoint','First aid','Support'].includes(d.role));
export default router;
