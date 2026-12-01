# Real-time Chat App (MERN + Socket.io)

## Features
- JWT auth (register / login), socket connections authenticated with the same token
- Rooms: create and join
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

Socket events: `room:join`, `room:leave`, `message:send` (with ack), `message:new`, `typing`, `presence`, `room:created`.

## Roadmap
- [ ] Redis adapter for multi-server scaling
- [ ] Read receipts
- [ ] Image / file sharing
- [ ] Direct messages
- [ ] Rate limiting
