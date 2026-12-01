import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.js';
import roomRoutes from './routes/rooms.js';
import inviteRoutes from './routes/invites.js';
import { registerSocket } from './socket.js';
import { syncMembershipsFromRooms } from './models/Membership.js';

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: process.env.CLIENT_URL } });
app.set('io', io);

app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api', inviteRoutes);
app.get('/api/health', (_req, res) => res.json({ ok: true }));

registerSocket(io);

await mongoose.connect(process.env.MONGO_URI);
console.log('MongoDB connected');

// Migrate existing rooms: one Membership document per (room, member) and the
// 'owner' role for each room's creator. Idempotent.
try {
  const backfill = await syncMembershipsFromRooms();
  if (backfill.created || backfill.promoted) {
    console.log(
      `Memberships backfilled: ${backfill.created} created, ${backfill.promoted} promoted to owner`
    );
  }
} catch {
  console.log('Membership backfill skipped');
}

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
