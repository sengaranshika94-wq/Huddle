import { Router } from 'express';
import mongoose from 'mongoose';
import Room from '../models/Room.js';
import User from '../models/User.js';
import Invite from '../models/Invite.js';
import { ensureMembership, isRoomMember } from '../models/Membership.js';
import { joinUserSocketsToRoom, roomChannel } from '../socket.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// Invite a user to a private room (any current member may invite)
router.post('/rooms/:id/invites', requireAuth, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ error: 'Room not found' });
  try {
    const room = await Room.findById(req.params.id).select('name isPrivate type');
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.type === 'dm') return res.status(400).json({ error: 'Not available in direct messages' });
    if (!room.isPrivate) return res.status(400).json({ error: 'Invites are only for private rooms' });
    if (!(await isRoomMember(room._id, req.user.id))) {
      return res.status(403).json({ error: 'Only room members can invite' });
    }

    const rawUsername = req.body?.username;
    if (typeof rawUsername !== 'string') {
      return res.status(400).json({ error: 'Username must be a string' });
    }
    const username = rawUsername.trim();
    if (!username) return res.status(400).json({ error: 'Username is required' });

    const invitee = await User.findOne({ username });
    if (!invitee) return res.status(404).json({ error: 'User not found' });
    if (await isRoomMember(room._id, invitee._id)) {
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
    // Only expose room name/privacy to the invitee, never internal room fields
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

    const room = await Room.findById(invite.room);
    if (!room) return res.status(404).json({ error: 'Room not found' });
    if (room.type === 'dm') return res.status(400).json({ error: 'Not available in direct messages' });

    // Claim the invite atomically: of two simultaneous accepts only one finds
    // it still pending, so the outcome is a single accept.
    const claimed = await Invite.findOneAndUpdate(
      { _id: invite._id, invitedUser: req.user.id, status: 'pending' },
      { $set: { status: 'accepted' } },
      { new: true }
    );
    if (!claimed) return res.status(409).json({ error: 'This invite is no longer pending' });

    // Accepting the invite is the same as joining: membership + live channels.
    // ensureMembership rides the unique {room,user} index, so even a duplicate
    // accept can never produce a second Membership document.
    const io = req.app.get('io');
    await ensureMembership(room._id, req.user.id);
    joinUserSocketsToRoom(io, req.user.id, room._id);
    // The new member's open panels (and everyone else's) refetch the list
    io.to(roomChannel(room._id)).emit('room:members_changed', { roomId: String(room._id) });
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
