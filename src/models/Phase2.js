import mongoose from 'mongoose';
const {Schema}=mongoose;
const settingsSchema = new Schema({_id:{type:String,default:'event'},registrationOpen:{type:Boolean,default:true},deadline:{type:Date,default:null},eventDate:{type:Date,default:null},message:{type:String,maxlength:500,default:''},updatedBy:{type:Schema.Types.ObjectId,ref:'User'}},{timestamps:true});
const scheduleSchema=new Schema({title:{type:String,required:true,maxlength:140},venue:{type:String,maxlength:160,default:''},start:{type:Date,required:true},end:{type:Date,required:true},status:{type:String,enum:['Scheduled','Delayed','In progress','Completed','Cancelled'],default:'Scheduled'},notes:{type:String,maxlength:500,default:''},updatedBy:{type:Schema.Types.ObjectId,ref:'User',required:true}},{timestamps:true});
const dutySchema=new Schema({staffName:{type:String,required:true,maxlength:120},role:{type:String,enum:['Registration','Event','Checkpoint','First aid','Support'],required:true},location:{type:String,required:true,maxlength:160},start:{type:Date,required:true},end:{type:Date,required:true},updatedBy:{type:Schema.Types.ObjectId,ref:'User',required:true}},{timestamps:true});
export const Phase2Settings=mongoose.model('Phase2Settings',settingsSchema);
export const ScheduleEntry=mongoose.model('ScheduleEntry',scheduleSchema);
export const DutyEntry=mongoose.model('DutyEntry',dutySchema);
