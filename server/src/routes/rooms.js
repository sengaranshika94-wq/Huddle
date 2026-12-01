import { Router } from 'express';
import Room from '../models/Room.js';
import Message from '../models/Message.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (_req, res) => {
  const rooms = await Room.find().sort({ createdAt: 1 });
  res.json(rooms);
});

router.post('/', async (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Room name is required' });
    const room = await Room.create({ name, createdBy: req.user.id });
    req.app.get('io').emit('room:created', room);
    res.status(201).json(room);
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: 'A room with that name already exists' });
    res.status(500).json({ error: 'Could not create room' });
  }
});

// Cursor pagination: GET /api/rooms/:id/messages?before=<ISO date>&limit=30
router.get('/:id/messages', async (req, res) => {
  const limit = Math.min(parseInt(req.query.limit) || 30, 100);
  const query = { room: req.params.id };
  if (req.query.before) query.createdAt = { $lt: new Date(req.query.before) };

  const docs = await Message.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1) // fetch one extra to know if more exist
    .populate('sender', 'username');

  const hasMore = docs.length > limit;
  const messages = docs.slice(0, limit).reverse(); // oldest -> newest for display
  res.json({ messages, hasMore });
});

export default router;
