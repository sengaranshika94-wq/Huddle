import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true, trim: true, maxlength: 2000 },
  },
  { timestamps: true }
);

// Fast "latest messages in a room" and pagination queries
messageSchema.index({ room: 1, createdAt: -1 });
// Unread counts scan one room in _id order: { room, _id > lastReadMessage }
messageSchema.index({ room: 1, _id: 1 });

export default mongoose.model('Message', messageSchema);
