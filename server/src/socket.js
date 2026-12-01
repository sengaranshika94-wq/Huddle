import mongoose from 'mongoose';
import Room, { isRoomMember } from './models/Room.js';
import Message from './models/Message.js';
import { verifyToken } from './middleware/auth.js';

// userId -> number of open sockets (a user may have several tabs)
const onlineCounts = new Map();
const usernames = new Map();

const onlineList = () => [...onlineCounts.keys()].map((id) => usernames.get(id));

// Returns the room only if the user is allowed in it; otherwise null.
async function memberRoom(roomId, userId) {
  if (!mongoose.isValidObjectId(roomId)) return null;
  const room = await Room.findById(roomId).select('members createdBy');
  return isRoomMember(room, userId) ? room : null;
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
    // Personal room so the server can target this user (e.g. live invites)
    socket.join(`user:${id}`);
    io.emit('presence', onlineList());

    // Socket rooms are only joined after a server-side membership check
    socket.on('room:join', async (roomId, ack) => {
      try {
        const room = await memberRoom(roomId, id);
        if (!room) return ack?.({ error: 'You are not a member of this room' });
        socket.join(String(room._id));
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Could not join room' });
      }
    });

    socket.on('room:leave', (roomId) => socket.leave(String(roomId)));

    socket.on('message:send', async (payload, ack)=> {
      try {
        const { roomId, text } = payload ?? {};
        const clean = (text || '').trim();
        if (!clean) return ack?.({ error: 'Empty message' });

        // Never trust the client: re-check membership before writing
        const room = await memberRoom(roomId, id);
        if (!room) return ack?.({ error: 'You are not a member of this room' });

        const saved = await Message.create({ room: room._id, sender: id, text: clean });
        const msg = await saved.populate('sender', 'username');
        io.to(String(room._id)).emit('message:new', msg);
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Could not send message' });
      }
    });

    socket.on('typing', ({ roomId, isTyping }) => {
      // Only relay typing for rooms this socket actually joined
      if (!socket.rooms.has(String(roomId))) return;
      socket.to(String(roomId)).emit('typing', { roomId, username, isTyping });
    });

    socket.on('disconnect', () => {
      const left = (onlineCounts.get(id) || 1) - 1;
      if (left <= 0) onlineCounts.delete(id);
      else onlineCounts.set(id, left);
      io.emit('presence', onlineList());
    });
  });
}
