import { Router } from 'express';
import mongoose from 'mongoose';
import Room, { isRoomMember } from '../models/Room.js';
import User from '../models/User.js';
import Invite from '../models/Invite.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Invite a user to a private room (any current member may invite)
router.post('/rooms/:id/invites', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id).select('name isPrivate members createdBy');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (!room.isPrivate) return res.status(400).json({ error: 'Invites are only for private rooms' });
    if (!isRoomMember(room, req.user.id)) {
      return res.status(403).json({ error: 'Only room members can invite' });
    }

    const username = (req.body?.username || '').trim();
    if (!username) return res.status(400).json({ error: 'Username is required' });

    const invitee = await User.findOne({ username });
    if (!invitee) return res.status(404).json({ error: 'User not found' });
    if (isRoomMember(room, invitee._id)) {
      return res.status(409).json({ error: 'User is already a member' });
    }

    const pending = await Invite.findOne({
      room: room._id,
      invitedUser: invitee._id,
      status: 'pending',
    });
    if (pending) return res.status(409).json({ error: 'User already has a pending invite' });

    const invite = await Invite.create({
      room: room._id,
      invitedUser: invitee._id,
      invitedBy: req.user.id,
    });
    // Only expose room name/privacy to the invitee, never the members array
    await invite.populate([
      { path: 'room', select: 'name isPrivate' },
      { path: 'invitedBy', select: 'username' },
    ]);

    req.app.get('io').to(`user:${invitee._id}`).emit('invite:received', invite);
    res.status(201).json(invite);
  } catch (err) {
    // The partial unique index is the final guard against concurrent duplicates
    if (err.code === 11000) return res.status(409).json({ error: 'User already has a pending invite' });
    res.status(500).json({ error: 'Could not send invite' });
  }
});

// Pending invites for the current user
router.get('/invites', requireAuth, async (req, res) => {
  try {
    const invites = await Invite.find({ invitedUser: req.user.id, status: 'pending' })
      .populate('room', 'name isPrivate')
      .populate('invitedBy', 'username')
      .sort({ createdAt: -1 });
    res.json(invites);
  } catch {
    res.status(500).json({ error: 'Could not load invites' });
  }
});

// Accept an invite: join the room and mark the invite accepted
router.post('/invites/:id/accept', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Invite not found' });
  try {
    const invite = await Invite.findById(req.params.id);
    if (!invite) return res.status(404).json({ error: 'Invite not found' });
    if (String(invite.invitedUser) !== String(req.user.id)) {
      return res.status(403).json({ error: 'This invite is not yours' });
    }
    if (invite.status !== 'pending') {
      return res.status(409).json({ error: 'This invite is no longer pending' });
    }

    const room = await Room.findByIdAndUpdate(
      invite.room,
      { $addToSet: { members: req.user.id } },
      { new: true }
    );
    if (!room) return res.status(404).json({ error: 'Room not found' });

    invite.status = 'accepted';
    await invite.save();
    res.json(room);
  } catch {
    res.status(500).json({ error: 'Could not accept invite' });
  }
});

// Decline an invite
router.post('/invites/:id/decline', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Invite not found' });
  try {
    const invite = await Invite.findById(req.params.id);
    if (!invite) return res.status(404).json({ error: 'Invite not found' });
    if (String(invite.invitedUser) !== String(req.user.id)) {
      return res.status(403).json({ error: 'This invite is not yours' });
    }
    if (invite.status !== 'pending') {
      return res.status(409).json({ error: 'This invite is no longer pending' });
    }

    invite.status = 'declined';
    await invite.save();
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not decline invite' });
  }
});

export default router;
