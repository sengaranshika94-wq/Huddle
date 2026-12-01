import { Router } from 'express';
import mongoose from 'mongoose';
import Room, { isRoomMember } from '../models/Room.js';
import Message from '../models/Message.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// Rooms the current user has joined
router.get('/', async (req, res) => {
  const rooms = await Room.find({
    $or: [{ members: req.user.id }, { createdBy: req.user.id }],
  }).sort({ createdAt: 1 });
  res.json(rooms);
});

// Public rooms the current user has not joined yet
router.get('/browse', async (req, res) => {
  const rooms = await Room.find({
    isPrivate: { $ne: true },
    members: { $ne: req.user.id },
    createdBy: { $ne: req.user.id },
  }).sort({ createdAt: 1 });
  res.json(rooms);
});

router.post('/', async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const isPrivate = req.body.isPrivate === true;
    if (!name) return res.status(400).json({ error: 'Room name is required' });

    const room = await Room.create({ name, isPrivate, createdBy: req.user.id, members: [req.user.id] });
    // Only public rooms are announced; private ones stay invisible to non-members
    if (!room.isPrivate) req.app.get('io').emit('room:created', room);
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
    if (isRoomMember(room, req.user.id)) return res.json(room);
    if (room.isPrivate) return res.status(403).json({ error: 'This room is invite only' });

    const joined = await Room.findByIdAndUpdate(
      room._id,
      { $addToSet: { members: req.user.id } },
      { new: true }
    );
    res.json(joined);
  } catch {
    res.status(500).json({ error: 'Could not join room' });
  }
});

// Cursor pagination: GET /api/rooms/:id/messages?before=<ISO date>&limit=30
router.get('/:id/messages', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });

  const room = await Room.findById(req.params.id).select('members createdBy');
  if (!room) return res.status(404).json({ error: 'Room not found' });
  if (!isRoomMember(room, req.user.id)) {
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
});

export default router;
