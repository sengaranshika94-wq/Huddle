# Real-time Chat App (MERN + Socket.io)

## Features
- JWT auth (register / login), socket connections authenticated with the same token
- Rooms: create and join
- Room membership authorization: public rooms anyone can join, private rooms are invite only; only members can read history or send messages (checked server-side on every REST call and socket event)
- A `Membership` document per (room, user) is the single source of truth for access, with `role: 'owner' | 'member'`; `Room.createdBy` is display data only and never grants access. The owner can remove members and delete the room; the owner cannot leave or be kicked
- Private-room invites: members invite by username, invitees accept or decline, live delivery over Socket.io
- Real-time messages saved to MongoDB
- Cursor-based pagination ("Load older messages")
- Typing indicators and online presence (multi-tab safe)
- Per-room unread badges: server-side read pointer per (room, user), cleared on open and synced across tabs

## Run locally
Requirements: Node 18+, MongoDB running locally (or an Atlas URI).

```bash
# terminal 1
cd server
cp .env.example .env      # edit JWT_SECRET and MONGO_URI
npm install
npm run dev

# terminal 2
cd client
cp .env.example .env
npm install
npm run dev
```
Open http://localhost:5173 in two different browsers (or one normal + one incognito window), register two users, and chat.

## Deploy

### Server on Render
- Build command: `npm ci`
- Start command: `npm start` (`node src/index.js`)
- Environment variables:
  - `MONGO_URI` - MongoDB Atlas connection string
  - `JWT_SECRET` - long random string used to sign JWTs
  - `CLIENT_ORIGIN` - comma-separated allowed browser origins, e.g. `https://your-app.vercel.app,http://localhost:5173`
  - `PORT` - set automatically by Render (defaults to 5000)
- Health check: `GET /api/health` returns `{ "ok": true }`

### Client on Vercel
- Root directory: `client`
- Build command: `npm run build`
- Output directory: `dist`
- Environment variable:
  - `VITE_API_URL` - public URL of the Render server, e.g. `https://your-server.onrender.com`

## Architecture
React (Vite) <-> REST (auth, rooms, message history) + Socket.io (live events) <-> Express <-> MongoDB

Socket events: `room:join` (with ack), `room:leave`, `message:send` (with ack), `mark_read` (`{ roomId, messageId }`, with ack), `message:new`, `read_updated`, `room:read` (`{ roomId, userId, messageId }`, emitted to the room channel when a member's pointer genuinely moves forward, so every member can repaint their "Seen" label), `typing`, `presence`, `room:created`, `invite:received`, `room:removed` (`{ roomId }`, sent when you leave a room, are removed from it, or it is deleted). Each connection joins a personal `user:<userId>` room (used for invites and cross-tab `read_updated`) plus a `room:<roomId>` channel for every room the user belongs to, so badges update for rooms that are not currently open.

REST: `GET /api/rooms` (joined rooms, each with a computed `unread` count), `GET /api/rooms/browse` (public rooms to join), `POST /api/rooms` (`{ name, isPrivate }`), `POST /api/rooms/:id/join`, `GET /api/rooms/:id/reads` (members only; returns `[{ user: { _id, username }, lastReadMessage }]` for every membership, where `lastReadMessage` is the message id or `null`), `POST /api/rooms/:id/leave` (not for the owner), `DELETE /api/rooms/:id/members/:userId` (owner only), `DELETE /api/rooms/:id` (owner only), `GET /api/rooms/:id/messages` (members only), `POST /api/rooms/:id/invites` (`{ username }`, private rooms, members only), `GET /api/invites` (my pending invites), `POST /api/invites/:id/accept`, `POST /api/invites/:id/decline`.

Existing databases: `cd server && node scripts/migrate-members.js` ensures every room's creator holds a `Membership` with the `owner` role. It is idempotent, never deletes rows, and never touches an existing `lastReadMessage`.

## Roadmap
- [ ] Redis adapter for multi-server scaling
- [x] Per-room read state and unread badges
- [ ] Image / file sharing
- [ ] Direct messages
- [ ] Rate limiting
