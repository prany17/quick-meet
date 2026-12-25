# Quick Meet

A full-stack **1-on-1 video calling web app** built with React, WebRTC, Socket.IO, Express, and MongoDB. Supports authenticated rooms, screen sharing, real-time in-call chat, single active session enforcement, and responsive controls.

> **Live Demo:** _Add your Vercel URL here once deployed._

## Features

- **Peer-to-peer WebRTC Video & Audio** — Direct browser-to-browser calls with STUN (and optional env-driven TURN server support for strict NATs).
- **Screen Sharing** — One-click screen share using `getDisplayMedia` + `replaceTrack`, with automatic fallback when stopped from the browser bar.
- **Real-time In-Call Chat** — Socket.IO messaging scoped to the active room with timestamps, sender labels, auto-scroll, and unread badge count.
- **Shareable Invite Links** — Copy room code or full invite URL; signed-out recipients are redirected back into the room right after signing in.
- **JWT Auth & Active Session Enforcement** — Password hashing with `bcryptjs`, single active session per account (with automatic 2-minute inactivity timeout + 30s heartbeat so closed tabs never lock you out), and authenticated Socket.IO signaling.
- **Room Guards** — Prevents the same user from joining the same room in multiple tabs and caps each room at 2 participants.
- **Graceful Media Fallback** — Falls back cleanly from video+audio → audio-only → watch/chat mode when camera or mic permissions are unavailable.
- **Render Cold-Start Handling** — Background `/health` wake-up ping with a subtle status banner when free-tier hosting is spinning up.

## Tech Stack

- **Frontend:** React 19, Vite 7, React Router 7, Tailwind CSS 3, Axios, Socket.IO Client, Lucide React
- **Backend:** Node.js (ESM), Express 5, Socket.IO 4, Mongoose 8, JWT, `bcryptjs`, `nanoid`
- **Database:** MongoDB (Atlas or local)
- **Hosting:** Vercel (frontend) + Render (backend)

## Project Structure

```text
quick-meet/
├── backend/
│   ├── config/db.js              # MongoDB connection
│   ├── controllers/
│   │   ├── authController.js     # Register, login, logout, me, heartbeat
│   │   └── roomController.js     # Create & join rooms
│   ├── middleware/
│   │   └── authMiddleware.js     # JWT + active session verification
│   ├── models/
│   │   ├── Room.js
│   │   └── User.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   └── roomRoutes.js
│   ├── utils/generateToken.js    # JWT signing with session ID (sid)
│   ├── server.js                 # Express app, CORS, /health & Socket.IO signaling
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── api/api.js            # Axios client & health ping
    │   ├── components/VideoCall.jsx
    │   ├── context/AuthContext.jsx
    │   ├── pages/
    │   │   ├── Dashboard.jsx
    │   │   ├── JoinRoom.jsx
    │   │   ├── Login.jsx
    │   │   └── Signup.jsx
    │   ├── App.jsx
    │   ├── index.css
    │   └── main.jsx
    ├── vercel.json               # SPA routing rewrite
    └── .env.example
```

## API & Socket Overview

### REST Endpoints
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/health` | Public | Health check / wake-up endpoint |
| `POST` | `/api/auth/register` | Public | Create a new user account |
| `POST` | `/api/auth/login` | Public | Sign in (enforces single active session) |
| `POST` | `/api/auth/logout` | Bearer | Sign out and release active session |
| `GET` | `/api/auth/me` | Bearer | Verify current session & return user |
| `POST` | `/api/auth/heartbeat` | Bearer | Keep active session alive |
| `POST` | `/api/room/create` | Bearer | Create a new room |
| `POST` | `/api/room/join` | Bearer | Validate & join an existing room |

### Socket.IO Events
Authenticated via `socket.handshake.auth.token`.
- Client → Server: `join-room`, `leave-room`, `offer`, `answer`, `candidate`, `send-message`
- Server → Client: `room-joined`, `join-error`, `ready-for-call`, `offer`, `answer`, `candidate`, `receive-message`, `user-disconnected`

## Running Locally

### Prerequisites
- Node.js 18+
- MongoDB Atlas cluster or local MongoDB instance

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env   # Fill in MONGO_URI and JWT_SECRET
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
cp .env.example .env   # Defaults to http://localhost:5000
npm run dev
```

Open `http://localhost:5173`. To test a call locally, sign up with two different accounts (e.g., normal browser window + Incognito window) and join the same room.

## Deployment

### Backend (Render)
- Create a **Web Service** pointing to `backend/` (Root Directory: `backend`).
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/health`
- Environment variables:
  - `MONGO_URI` — MongoDB Atlas connection string (ensure Render/Atlas Network Access allows `0.0.0.0/0`)
  - `JWT_SECRET` — Strong random string
  - `FRONTEND_URLS` — Your Vercel production URL (comma-separated if multiple, no trailing slashes)

### Frontend (Vercel)
- Import the repository with Root Directory set to `frontend`.
- Framework preset: **Vite** (`npm run build`, output `dist`).
- Environment variables:
  - `VITE_BACKEND_URL` — Your Render backend URL (no trailing slash)
  - _(Optional)_ `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`

## License

ISC
