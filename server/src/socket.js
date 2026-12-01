import Message from './models/Message.js';
import { verifyToken } from './middleware/auth.js';

// userId -> number of open sockets (a user may have several tabs)
const onlineCounts = new Map();
const usernames = new Map();

const onlineList = () => [...onlineCounts.keys()].map((id) => usernames.get(id));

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
    io.emit('presence', onlineList());

    socket.on('room:join', (roomId) => socket.join(roomId));
    socket.on('room:leave', (roomId) => socket.leave(roomId));

    socket.on('message:send', async ({ roomId, text }, ack) => {
      try {
        const clean = (text || '').trim();
        if (!clean) return ack?.({ error: 'Empty message' });
        const saved = await Message.create({ room: roomId, sender: id, text: clean });
        const msg = await saved.populate('sender', 'username');
        io.to(roomId).emit('message:new', msg);
        ack?.({ ok: true });
      } catch {
        ack?.({ error: 'Could not send message' });
      }
    });

    socket.on('typing', ({ roomId, isTyping }) => {
      socket.to(roomId).emit('typing', { roomId, username, isTyping });
    });

    socket.on('disconnect', () => {
      const left = (onlineCounts.get(id) || 1) - 1;
      if (left <= 0) onlineCounts.delete(id);
      else onlineCounts.set(id, left);
      io.emit('presence', onlineList());
    });
  });
}
