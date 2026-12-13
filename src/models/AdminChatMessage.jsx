import mongoose from "mongoose";
const { Schema } = mongoose;
const schema = new Schema({
  sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
  senderName: { type: String, required: true, maxlength: 100 },
  senderDepartment: { type: String, required: true, enum: ["main", "registration", "event", "checkpoint"] },
  recipient: { type: Schema.Types.ObjectId, ref: "User", default: null },
  text: { type: String, required: true, trim: true, maxlength: 2000 },
  clientId: { type: String, required: true, maxlength: 80 },
  readBy: [{ type: Schema.Types.ObjectId, ref: "User" }]
}, { timestamps: true });
schema.index({ sender: 1, clientId: 1 }, { unique: true });
schema.index({ recipient: 1, _id: -1 });
schema.index({ sender: 1, recipient: 1, _id: -1 });
export default mongoose.model("AdminChatMessage", schema);
