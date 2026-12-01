import mongoose from 'mongoose';

const roomSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 30 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    isPrivate: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Fast "my rooms" lookups
roomSchema.index({ members: 1 });

// A room's creator always counts as a member (also covers rooms made before
// membership existed, where the members array may be empty).
export function isRoomMember(room, userId) {
  if (!room || !userId) return false;
  const me = String(userId);
  if (room.createdBy && String(room.createdBy) === me) return true;
  return (room.members || []).some((m) => String(m?._id ?? m) === me);
}

export default mongoose.model('Room', roomSchema);
