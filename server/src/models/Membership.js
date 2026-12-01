import mongoose from 'mongoose';
import Room from './Room.js';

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
// Nothing else (Room.createdBy, Room.members, client input) may grant access.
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

// Migration step (also runs at boot while Room.members still exists): make sure
// every (room, user) pair in the legacy arrays has a Membership, and that each
// room's creator holds the 'owner' role. Idempotent: it only inserts missing
// docs, promotes the creator, and never touches an existing read pointer.
export async function syncMembershipsFromRooms() {
  const rooms = await Room.find().select('members createdBy');
  const inserts = [];
  const promotions = [];

  for (const room of rooms) {
    const userIds = new Set((room.members || []).map((m) => String(m)));
    // The creator is always a member, even if the legacy array predates that
    if (room.createdBy) userIds.add(String(room.createdBy));
    for (const userId of userIds) {
      const isOwner = Boolean(room.createdBy) && String(room.createdBy) === userId;
      inserts.push({
        updateOne: {
          filter: { room: room._id, user: userId },
          update: { $setOnInsert: { joinedAt: new Date(), role: isOwner ? 'owner' : 'member' } },
          upsert: true,
        },
      });
      // Existing docs: promote the creator without disturbing lastReadMessage
      if (isOwner) {
        promotions.push({
          updateOne: {
            filter: { room: room._id, user: userId, role: { $ne: 'owner' } },
            update: { $set: { role: 'owner' } },
          },
        });
      }
    }
  }

  let created = 0;
  if (inserts.length) {
    const inserted = await Membership.bulkWrite(inserts, { ordered: false });
    created = inserted.upsertedCount || 0;
  }
  let promoted = 0;
  if (promotions.length) {
    const updated = await Membership.bulkWrite(promotions, { ordered: false });
    promoted = updated.modifiedCount || 0;
  }

  return { rooms: rooms.length, created, promoted, total: await Membership.countDocuments() };
}
