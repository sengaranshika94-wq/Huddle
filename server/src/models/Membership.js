import mongoose from 'mongoose';

// One document per (room, user): a document existing IS the authorization to
// read/send in that room. It also carries the user's read pointer and role, so
// membership and unread counts have a single source of truth.
const membershipSchema = new mongoose.Schema(
  {
    room: { type: mongoose.Schema.Types.ObjectId, ref: 'Room', required: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // 'owner' may delete the room and remove members; 'member' may only leave
    role: { type: String, enum: ['owner', 'member'], default: 'member' },
    // Last message this user has read; null means "nothing read yet"
    lastReadMessage: { type: mongoose.Schema.Types.ObjectId, ref: 'Message', default: null },
    joinedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

// One membership per user per room (also the guard against duplicate joins)
membershipSchema.index({ room: 1, user: 1 }, { unique: true });
// "all my memberships" lookups when building GET /api/rooms
membershipSchema.index({ user: 1 });

const Membership = mongoose.model('Membership', membershipSchema);

export default Membership;

// The only authorization primitive: a Membership document for (room, user).
// Nothing else (Room.createdBy, client input, socket rooms) may grant access.
export async function findMembership(roomId, userId) {
  if (!mongoose.isValidObjectId(roomId) || !mongoose.isValidObjectId(userId)) return null;
  return Membership.findOne({ room: roomId, user: userId });
}

export async function isRoomMember(roomId, userId) {
  return Boolean(await findMembership(roomId, userId));
}

// Find-or-create without a read-then-write race: the unique index makes a
// concurrent upsert fail with 11000, and we simply re-read the winner's doc.
// `role` only applies when the document is created, never to an existing one.
export async function ensureMembership(roomId, userId, role = 'member') {
  try {
    return await Membership.findOneAndUpdate(
      { room: roomId, user: userId },
      { $setOnInsert: { joinedAt: new Date(), role } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  } catch (err) {
    if (err?.code === 11000) return Membership.findOne({ room: roomId, user: userId });
    throw err;
  }
}
