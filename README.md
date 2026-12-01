# Real-time Chat App (MERN + Socket.io)

## Features
- JWT auth (register / login), socket connections authenticated with the same token
- Rooms: create and join
- Room membership authorization: public rooms anyone can join, private rooms are invite only; only members can read history or send messages (checked server-side on every REST call and socket event)
- Private-room invites: members invite by username, invitees accept or decline, live delivery over Socket.io
- Real-time messages saved to MongoDB
- Cursor-based pagination ("Load older messages")
- Typing indicators and online presence (multi-tab safe)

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

## Architecture
React (Vite) <-> REST (auth, rooms, message history) + Socket.io (live events) <-> Express <-> MongoDB

Socket events: `room:join` (with ack), `room:leave`, `message:send` (with ack), `message:new`, `typing`, `presence`, `room:created`, `invite:received`. Each connection also joins a personal `user:<userId>` room so the server can target invites.

REST: `GET /api/rooms` (joined rooms), `GET /api/rooms/browse` (public rooms to join), `POST /api/rooms` (`{ name, isPrivate }`), `POST /api/rooms/:id/join`, `GET /api/rooms/:id/messages` (members only), `POST /api/rooms/:id/invites` (`{ username }`, private rooms, members only), `GET /api/invites` (my pending invites), `POST /api/invites/:id/accept`, `POST /api/invites/:id/decline`.

## Roadmap
- [ ] Redis adapter for multi-server scaling
- [ ] Read receipts
- [ ] Image / file sharing
- [ ] Direct messages
- [ ] Rate limiting
