import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.js';
import roomRoutes from './routes/rooms.js';
import inviteRoutes from './routes/invites.js';
import dmRoutes from './routes/dms.js';
import { registerSocket } from './socket.js';

// Configuration comes only from the environment; refuse to start without it.
const REQUIRED_ENV = ['MONGO_URI', 'JWT_SECRET'];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length) {
  console.error(`Missing required environment variables: ${missingEnv.join(', ')}`);
  process.exit(1);
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception:', err);
});

const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const app = express();
// Render (and most PaaS hosts) terminate TLS in front of the app, so trust
// exactly one proxy hop to get the real client IP for rate limiting.
app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: CLIENT_ORIGINS }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_ORIGINS } });
app.set('io', io);

const limiterOptions = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false,
};
const apiLimiter = rateLimit({
  ...limiterOptions,
  limit: 300,
  handler: (_req, res) =>
    res.status(429).json({ error: 'Too many requests, please try again later' }),
});
const authLimiter = rateLimit({
  ...limiterOptions,
  limit: 20,
  skipSuccessfulRequests: true,
  handler: (_req, res) =>
    res.status(429).json({ error: 'Too many authentication attempts, please try again later' }),
});

app.use('/api', apiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/dms', dmRoutes);
app.use('/api', inviteRoutes);
app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Final safety net: any error passed to next() becomes a JSON 500, never HTML
app.use((err, req, res, next) => {
  console.error('API error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Server error' });
});

registerSocket(io);

await mongoose.connect(process.env.MONGO_URI);
console.log('MongoDB connected');

const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
