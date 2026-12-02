import { Router } from 'express';
import mongoose from 'mongoose';
import Room from '../models/Room.js';
import User from '../models/User.js';
import { ensureMembership } from '../models/Membership.js';
import { joinUserSocketsToRoom, userChannel } from '../socket.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// Start (or reopen) the one-to-one DM between the current user and `userId`.
// Access is granted by the two Membership rows, exactly like a normal room.
router.post('/', async (req, res) => {
  const { userId } = req.body ?? {};
  if (!mongoose.isValidObjectId(userId)) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (String(userId) === String(req.user.id)) {
    return res.status(400).json({ error: 'Cannot start a direct message with yourself' });
  }

  try {
    const other = await User.findById(userId).select('_id username');
    if (!other) return res.status(404).json({ error: 'User not found' });

    // Sorted pairKey makes A->B and B->A resolve to the same room
    const pairKey = [String(req.user.id), String(other._id)].sort().join('_');
    const name = `dm:${pairKey}`;

    let room = await Room.findOne({ pairKey });
    let created = false;
    if (!room) {
      try {
        room = await Room.create({
          name,
          isPrivate: true,
          type: 'dm',
          pairKey,
          createdBy: req.user.id,
        });
        created = true;
      } catch (err) {
        // Two users starting the same DM at once: the unique pairKey index
        // lets exactly one create succeed; the loser re-reads that room.
        if (err?.code !== 11000) throw err;
        room = await Room.findOne({ pairKey });
      }
    }
    if (!room) return res.status(500).json({ error: 'Could not start direct message' });

    await ensureMembership(room._id, req.user.id, 'member');
    await ensureMembership(room._id, other._id, 'member');

    const io = req.app.get('io');
    joinUserSocketsToRoom(io, req.user.id, room._id);
    joinUserSocketsToRoom(io, other._id, room._id);

    if (created) {
      // Never broadcast to everyone: each side only learns about its own DM
      io.to(userChannel(req.user.id)).emit('room:created', {
        ...room.toObject(),
        otherUser: { _id: other._id, username: other.username },
      });
      io.to(userChannel(other._id)).emit('room:created', {
        ...room.toObject(),
        otherUser: { _id: req.user.id, username: req.user.username },
      });
    }

    res.json({
      ...room.toObject(),
      otherUser: { _id: other._id, username: other.username },
    });
  } catch {
    res.status(500).json({ error: 'Could not start direct message' });
  }
});

export default router;
