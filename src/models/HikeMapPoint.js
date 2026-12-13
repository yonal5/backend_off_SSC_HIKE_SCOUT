import mongoose from 'mongoose';

// Separate collection: no changes to checkpoints, passes or scan records.
// Deterministic string primary keys ensure only one map pin per checkpoint.
const schema = new mongoose.Schema({
  _id: { type: String, required: true },
  kind: { type: String, required: true, enum: ['checkpoint','medical','assistance','water'] },
  checkpoint: { type: mongoose.Schema.Types.ObjectId, ref: 'HikeCheckpoint', default: null },
  name: { type: String, trim: true, maxlength: 100, default: '' },
  notes: { type: String, trim: true, maxlength: 300, default: '' },
  latitude: { type: Number, required: true, min: -85.05112878, max: 85.05112878 },
  longitude: { type: Number, required: true, min: -180, max: 180 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
export default mongoose.model('HikeMapPoint', schema);
