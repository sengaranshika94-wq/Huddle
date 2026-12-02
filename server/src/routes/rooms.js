import { Router } from 'express';
import mongoose from 'mongoose';
import Room from '../models/Room.js';
import Message from '../models/Message.js';
import Invite from '../models/Invite.js';
import Membership, { ensureMembership, findMembership, isRoomMember } from '../models/Membership.js';
import {
  joinUserSocketsToRoom,
  removeUserSocketsFromRoom,
  removeAllSocketsFromRoom,
  userChannel,
  roomChannel,
} from '../socket.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// Rooms the current user has joined, each with its unread count. The
// Membership rows decide which rooms those are; createdBy is display only.
router.get('/', async (req, res) => {
  try {
    const memberships = await Membership.find({ user: req.user.id }).select(
      'room lastReadMessage'
    );
    const rooms = await Room.find({ _id: { $in: memberships.map((m) => m.room) } }).sort({
      createdAt: 1,
    });
    const lastReadByRoom = new Map(memberships.map((m) => [String(m.room), m.lastReadMessage]));

    // Unread = messages from other people newer than my read pointer.
    // No membership (or a null pointer) means nothing has been read yet.
    const withUnread = await Promise.all(
      rooms.map(async (room) => {
        const lastRead = lastReadByRoom.get(String(room._id));
        const unread = await Message.countDocuments({
          room: room._id,
          sender: { $ne: req.user.id },
          ...(lastRead ? { _id: { $gt: lastRead } } : {}),
        });
        const data = { ...room.toObject(), type: room.type || 'room', unread };
        if (data.type === 'dm') {
          // The peer comes from the other Membership; a deleted account is null
          const other = await Membership.findOne({
            room: room._id,
            user: { $ne: req.user.id },
          }).populate('user', 'username');
          data.otherUser = other?.user
            ? { _id: other.user._id, username: other.user.username }
            : null;
        }
        return data;
      })
    );

    res.json(withUnread);
  } catch {
    res.status(500).json({ error: 'Could not load rooms' });
  }
});

// Public rooms the current user has not joined yet
router.get('/browse', async (req, res) => {
  try {
    const myRoomIds = await Membership.distinct('room', { user: req.user.id });
    const rooms = await Room.find({
      isPrivate: { $ne: true },
      type: { $ne: 'dm' },
      _id: { $nin: myRoomIds },
    }).sort({ createdAt: 1 });
    res.json(rooms);
  } catch {
    res.status(500).json({ error: 'Could not load rooms' });
  }
});

router.post('/', async (req, res) => {
  try {
    const body = req.body ?? {};
    if (typeof body.name !== 'string') {
      return res.status(400).json({ error: 'Room name must be a string' });
    }
    const name = body.name.trim();
    if (name.length < 1 || name.length > 40) {
      return res.status(400).json({ error: 'Room name must be between 1 and 40 characters' });
    }
    const isPrivate = body.isPrivate === true;

    const room = await Room.create({ name, isPrivate, createdBy: req.user.id });
    // The creator's membership is what makes them a member, with the owner role
    await ensureMembership(room._id, req.user.id, 'owner');
    joinUserSocketsToRoom(req.app.get('io'), req.user.id, room._id);
    // Only public rooms are announced; private ones (and DMs) stay invisible
    if (!room.isPrivate && room.type !== 'dm') req.app.get('io').emit('room:created', room);
    res.status(201).json(room);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'A room with that name already exists' });
    res.status(500).json({ error: 'Could not create room' });
  }
});

router.post('/:id/join', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.type === 'dm') return res.status(400).json({ error: 'Not available in direct messages' });
    if (await isRoomMember(room._id, req.user.id)) return res.json(room);
    if (room.isPrivate) return res.status(403).json({ error: 'This room is invite only' });

    // Joining is exactly "create my Membership": that row is the access grant
    const io = req.app.get('io');
    await ensureMembership(room._id, req.user.id);
    joinUserSocketsToRoom(io, req.user.id, room._id);
    // Open member panels refresh from the server, never from a local guess
    io.to(roomChannel(room._id)).emit('room:members_changed', { roomId: String(room._id) });
    res.json(room);
  } catch {
    res.status(500).json({ error: 'Could not join room' });
  }
});

// Members of a room, owner first. Only members may look at the list, and the
// populated user is trimmed to safe display fields (no passwordHash/email).
router.get('/:id/members', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id).select('_id');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!(await isRoomMember(room._id, req.user.id))) {
      return res.status(403).json({ error: 'You are not a member of this room' });
    }

    const memberships = await Membership.find({ room: room._id })
      .select('user role joinedAt')
      .populate('user', 'username');

    // Owner first, then join order; drop rows whose user no longer exists
    const ordered = memberships
      .filter((m) => m.user)
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
        return new Date(a.joinedAt) - new Date(b.joinedAt);
      });

    res.json(
      ordered.map((m) => ({
        user: { _id: m.user._id, username: m.user.username },
        role: m.role,
        joinedAt: m.joinedAt,
      }))
    );
  } catch {
    res.status(500).json({ error: 'Could not load members' });
  }
});

// Read pointers for every membership in a room. Members only; non-members
// get 403, missing or invalid rooms get 404. `lastReadMessage` may be null.
router.get('/:id/reads', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id).select('_id');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!(await isRoomMember(room._id, req.user.id))) {
      return res.status(403).json({ error: 'You are not a member of this room' });
    }

    const memberships = await Membership.find({ room: room._id })
      .populate('user', 'username');

    res.json(
      memberships.map((m) => ({
        user: { _id: m.user?._id, username: m.user?.
          username },
        lastReadMessage: m.lastReadMessage ? String(m.lastReadMessage) : null,
      }))
    );
  } catch {
    res.status(500).json({ error: 'Could not load read state' });
  }
});

// Leave a room you joined. The owner cannot leave: deleting the room is the
// only way out, so a room never ends up owned by somebody who is not in it.
router.post('/:id/leave', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id).select('_id type');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.type === 'dm') return res.status(400).json({ error: 'Not available in direct messages' });

    const membership = await findMembership(room._id, req.user.id);
    if (!membership) return res.status(404).json({ error: 'You are not a member of this room' });
    if (membership.role === 'owner') {
      return res.status(400).json({ error: 'You own this room, so you cannot leave it. Delete it instead.' });
    }

    // Deleting the membership is the only thing that revokes access
    await Membership.deleteOne({ _id: membership._id });

    const io = req.app.get('io');
    // Their sockets leave the channel first, so the panel event below is not
    // delivered to the user who just lost access.
    removeUserSocketsFromRoom(io, req.user.id, room._id);
    // Tell their other tabs to drop the room from the sidebar
    io.to(userChannel(req.user.id)).emit('room:removed', { roomId: String(room._id) });
    io.to(roomChannel(room._id)).emit('room:members_changed', { roomId: String(room._id) });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not leave room' });
  }
});

// Remove another member (room owner only).
router.delete('/:id/members/:userId', async (req, res) => {
  const { id, userId } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(userId)) {
    return res.status(404).json({ error: 'Room or member not found' });
  }
  try {
    const room = await Room.findById(id).select('_id type');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.type === 'dm') return res.status(400).json({ error: 'Not available in direct messages' });

    const caller = await findMembership(room._id, req.user.id);
    if (!caller || caller.role !== 'owner') {
      return res.status(403).json({ error: 'Only the room owner can remove members' });
    }
    const target = await findMembership(room._id, userId);
    if (!target) return res.status(404).json({ error: 'That user is not a member of this room' });
    if (target.role === 'owner') {
      return res.status(400).json({ error: 'The room owner cannot be removed' });
    }

    await Membership.deleteOne({ _id: target._id });

    const io = req.app.get('io');
    // Their live sockets leave the channel, so no further message:new reaches them
    removeUserSocketsFromRoom(io, userId, room._id);
    io.to(userChannel(userId)).emit('room:removed', { roomId: String(room._id) });
    io.to(roomChannel(room._id)).emit('room:members_changed', { roomId: String(room._id) });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not remove member' });
  }
});

// Delete a room and its pending invites (room owner only). Messages are left
// in place: every history route starts by loading the room, so they become
// unreachable rather than being destroyed.
router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id).select('_id type');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.type === 'dm') return res.status(400).json({ error: 'Not available in direct messages' });

    const membership = await findMembership(room._id, req.user.id);
    if (!membership || membership.role !== 'owner') {
      return res.status(403).json({ error: 'Only the room owner can delete this room' });
    }

    // Remove the room first: every authorization check loads it, so from this
    // moment on no member (or ex-member) can send, read or mark it read.
    await Promise.all([
      Room.deleteOne({ _id: room._id }),
      Membership.deleteMany({ room: room._id }),
      Invite.deleteMany({ room: room._id, status: 'pending' }),
    ]);

    const io = req.app.get('io');
    io.to(roomChannel(room._id)).emit('room:removed', { roomId: String(room._id) });
    removeAllSocketsFromRoom(io, room._id);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete room' });
  }
});

// Cursor pagination: GET /api/rooms/:id/messages?before=<ISO date>&limit=30
router.get('/:id/messages', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });

  try {
    const room = await Room.findById(req.params.id).select('_id');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!(await isRoomMember(room._id, req.user.id))) {
      return res.status(403).json({ error: 'You are not a member of this room' });
    }

    const limit = Math.min(parseInt(req.query.limit) || 30, 100);
    const query = { room: room._id };
    if (req.query.before) {
      const before = new Date(req.query.before);
      if (Number.isNaN(before.getTime())) return res.status(400).json({ error: 'Invalid before date' });
      query.createdAt = { $lt: before };
    }

    const docs = await Message.find(query)
      .sort({ createdAt: -1 })
      .limit(limit + 1) // fetch one extra to know if more exist
      .populate('sender', 'username');

    const hasMore = docs.length > limit;
    const messages = docs.slice(0, limit).reverse(); // oldest -> newest for display
    res.json({ messages, hasMore });
  } catch {
    res.status(500).json({ error: 'Could not load messages' });
  }
});

export default router;
