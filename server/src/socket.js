import mongoose from 'mongoose';
import Room from './models/Room.js';
import Message from './models/Message.js';
import Membership, { findMembership } from './models/Membership.js';
import { verifyToken } from './middleware/auth.js';

// Channel names. Sockets are only ever joined to these after a server-side
// membership check, never from client input alone.
export const userChannel = (userId) => `user:${userId}`;
export const roomChannel = (roomId) => `room:${roomId}`;

// userId -> number of open sockets (a user may have several tabs)
const onlineCounts = new Map();
const usernames = new Map();

// Simple in-memory sliding-window counters keyed by user id. Each store keeps
// only the timestamps inside its window, so it cannot grow without bound.
const messageRate = new Map();
const typingRate = new Map();
const readRate = new Map();

function allowHit(store, userId, limit, windowMs) {
  const now = Date.now();
  const cutoff = now - windowMs;
  const hits = (store.get(userId) || []).filter((t) => t > cutoff);
  if (hits.length >= limit) {
    store.set(userId, hits);
    return false;
  }
  hits.push(now);
  store.set(userId, hits);
  return true;
}

function clearRateLimits(userId) {
  messageRate.delete(userId);
  typingRate.delete(userId);
  readRate.delete(userId);
}

const onlineList = () => [...onlineCounts.keys()].map((id) => usernames.get(id));

// Returns the room only if the user has a Membership for it; otherwise null.
// This is the only access check for socket events: a Membership document is
// the source of truth, never Room.createdBy or client input.
async function memberRoom(roomId, userId) {
  if (!mongoose.isValidObjectId(roomId)) return null;
  const [room, membership] = await Promise.all([
    Room.findById(roomId).select('_id'),
    findMembership(roomId, userId),
  ]);
  return room && membership ? room : null;
}

// Subscribe every open socket of a user to a room they just joined, so all of
// their tabs (not just the one that made the request) get that room's events.
export function joinUserSocketsToRoom(io, userId, roomId) {
  try {
    io.in(userChannel(userId)).socketsJoin(roomChannel(roomId));
  } catch {
    // Best effort; sockets re-join their channels on reconnect
  }
}

// A user lost access to a room (left, was removed, or the room was deleted):
// every tab they have open must stop receiving that room's events. Sockets
// already connected stay connected, they just leave the room's channel.
export function removeUserSocketsFromRoom(io, userId, roomId) {
  try {
    io.in(userChannel(userId)).socketsLeave(roomChannel(roomId));
  } catch {
    // Best effort; a socket that reconnects re-joins from the DB, not from here
  }
}

// The room itself is gone: nobody may keep a channel subscription for it.
export function removeAllSocketsFromRoom(io, roomId) {
  try {
    io.in(roomChannel(roomId)).socketsLeave(roomChannel(roomId));
  } catch {
    // Best effort
  }
}

export function registerSocket(io) {
  // Authenticate every socket connection with the JWT
  io.use((socket, next) => {
    try {
      socket.user = verifyToken(socket.handshake.auth.token);
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { id, username } = socket.user;

    onlineCounts.set(id, (onlineCounts.get(id) || 0) + 1);
    usernames.set(id, username);
    // Personal room so the server can target this user (invites, read receipts)
    socket.join(userChannel(id));

    // Join every room this user belongs to, taken from their Membership rows.
    // A message in a room that is not open in this tab must still arrive,
    // because that is what bumps unread. Deliberately NOT awaited: handlers
    // below must be registered synchronously, otherwise packets a client sends
    // right after connecting (mark_read, message:send) arrive before any
    // listener exists and are dropped.
    Membership.find({ user: id })
      .select('room')
      .then((memberships) => {
        for (const m of memberships) socket.join(roomChannel(m.room));
      })
      .catch(() => {
        // A failed pre-join only delays live updates until they open the room
      });

    io.emit('presence', onlineList());

    // Socket rooms are only joined after a server-side membership check
    socket.on('room:join', async (roomId, ack) => {
      try {
        const room = await memberRoom(roomId, id);
        if (!room) return ack?.({ error: 'You are not a member of this room' });
        socket.join(roomChannel(room._id));
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Could not join room' });
      }
    });

    socket.on('room:leave', (roomId) => {
      if (!roomId) return;
      socket.leave(roomChannel(roomId));
    });

    socket.on('message:send', async (payload, ack) => {
      try {
        const { roomId, text } = payload ?? {};
        if (typeof text !== 'string') return ack?.({ error: 'Message text must be a string' });
        const clean = text.trim();
        if (!clean) return ack?.({ error: 'Empty message' });
        if (clean.length > 2000) {
          return ack?.({ error: 'Message must be 2000 characters or fewer' });
        }
        if (!allowHit(messageRate, id, 5, 3000)) {
          return ack?.({ error: 'You are sending messages too fast' });
        }

        // Never trust the client: re-check membership before writing
        const room = await memberRoom(roomId, id);
        if (!room) return ack?.({ error: 'You are not a member of this room' });

        const saved = await Message.create({ room: room._id, sender: id, text: clean });
        const msg = await saved.populate('sender', 'username');
        io.to(roomChannel(room._id)).emit('message:new', msg);
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Could not send message' });
      }
    });

    // "I have read up to messageId in roomId." The sender is always socket.user.
    socket.on('mark_read', async (payload, ack) => {
      try {
        const { roomId, messageId } = payload ?? {};
        if (!mongoose.isValidObjectId(roomId) || !mongoose.isValidObjectId(messageId)) {
          return ack?.({ error: 'Invalid room or message id' });
        }
        if (!allowHit(readRate, id, 10, 1000)) {
          return ack?.({ error: 'Too many read updates' });
        }

        // (a) only members may change their read pointer
        const room = await memberRoom(roomId, id);
        if (!room) return ack?.({ error: 'You are not a member of this room' });

        // (b) the message must actually belong to this room, so a client cannot
        // mark a room read using an id from somewhere else
        const message = await Message.findOne({ _id: messageId, room: room._id }).select('_id');
        if (!message) return ack?.({ error: 'Message not found in this room' });

        const membership = await findMembership(room._id, id);
        if (!membership) return ack?.({ error: 'Could not update read state' });

        // (c) forward only, in ONE atomic update: the filter rejects any pointer
        // that is already at or past this message, so there is no read-then-write
        // race between two tabs marking the same room read at the same moment.
        const readAt = message._id;
        const result = await Membership.updateOne(
          {
            _id: membership._id,
            $or: [{ lastReadMessage: null }, { lastReadMessage: { $lt: readAt } }],
          },
          { $set: { lastReadMessage: readAt } }
        );

        // (d) sync the user's other tabs (and only when the pointer really moved)
        if (result.modifiedCount > 0) {
          io.to(userChannel(id)).emit('read_updated', {
            roomId: String(room._id),
            messageId: String(message._id),
          });
          // Notify the room channel so every member can update their Seen label
          io.to(roomChannel(room._id)).emit('room:read', {
            roomId: String(room._id),
            userId: String(id),
            messageId: String(message._id),
          });
        }
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Could not mark as read' });
      }
    });

    socket.on('typing', (payload = {}) => {
      try {
        const { roomId, isTyping } = payload ?? {};
        // Only relay typing for rooms this socket actually joined
        if (!roomId || !socket.rooms.has(roomChannel(roomId))) return;
        // Drop extra start events silently, but always let "stopped" through
        if (isTyping && !allowHit(typingRate, id, 5, 3000)) return;
        socket.to(roomChannel(roomId)).emit('typing', { roomId, username, isTyping });
      } catch {
        // Ignore malformed typing payloads
      }
    });

    socket.on('disconnect', () => {
      const left = (onlineCounts.get(id) || 1) - 1;
      if (left <= 0) {
        onlineCounts.delete(id);
        // Last tab for this user is gone: release the sliding-window buckets
        clearRateLimits(id);
      } else {
        onlineCounts.set(id, left);
      }
      io.emit('presence', onlineList());
    });
  });
}
