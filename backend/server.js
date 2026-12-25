import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import roomRoutes from "./routes/roomRoutes.js";
import { verifyTokenAndSession } from "./middleware/authMiddleware.js";

dotenv.config();
connectDB();

const app = express();

// ---------- CORS CONFIG ----------
// ---------- CORS (robust, safe for credentials) ----------
const getAllowedOrigins = () => {
  // FRONTEND_URLS is a comma-separated env var you set on Render,
  // e.g. "https://quickmeet-fqjhogaxg-skys-projects-7877f88b.vercel.app,https://quickmeet-three.vercel.app"
  const envVal = (process.env.FRONTEND_URLS || "").trim();
  const fromEnv = envVal
    ? envVal
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  return [
    "http://localhost:5173", // local dev
    ...fromEnv,
  ];
};

const allowedOrigins = getAllowedOrigins();

app.use(
  cors({
    origin: (origin, callback) => {
      // allow requests with no origin (curl, Postman, same-origin server requests)
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.log("❌ CORS blocked:", origin);
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());

// ---------- HEALTH CHECK ----------
app.get("/", (_req, res) => {
  res.json({ status: "ok", service: "quick-meet-backend" });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", uptime: process.uptime() });
});

// ---------- API ROUTES ----------
app.use("/api/auth", authRoutes);
app.use("/api/room", roomRoutes);

// ---------- SOCKET.IO SERVER ----------
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Authenticate every Socket.IO connection using JWT + active session check
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error("Unauthorized: no token"));
    const user = await verifyTokenAndSession(token);
    if (!user) return next(new Error("Unauthorized: session expired"));
    socket.data.userId = user._id.toString();
    socket.data.userName = user.name;
    next();
  } catch {
    next(new Error("Unauthorized: invalid token"));
  }
});

const getRoomParticipants = (roomId) => {
  const clientIds = io.sockets.adapter.rooms.get(roomId);
  if (!clientIds) return [];
  const participants = [];
  for (const id of clientIds) {
    const s = io.sockets.sockets.get(id);
    if (s) {
      participants.push({
        socketId: s.id,
        userId: s.data.userId,
        name: s.data.userName,
      });
    }
  }
  return participants;
};

io.on("connection", (socket) => {
  console.log("🔌 User connected:", socket.id, socket.data.userName);

  socket.on("join-room", ({ roomId }) => {
    if (!roomId) return;

    // If this socket is already in the room, ignore duplicate join
    if (socket.data.roomId === roomId) return;

    const participants = getRoomParticipants(roomId);

    // Block same user joining the same room in multiple tabs/windows
    const alreadyInRoom = participants.some(
      (p) => p.userId === socket.data.userId && p.socketId !== socket.id
    );
    if (alreadyInRoom) {
      socket.emit("join-error", {
        code: "ALREADY_IN_ROOM",
        message: "You are already in this room in another tab or window.",
      });
      return;
    }

    // Enforce 1-on-1 room capacity (max 2 users)
    if (participants.length >= 2) {
      socket.emit("join-error", {
        code: "ROOM_FULL",
        message: "This room is full. Only 2 participants are allowed per call.",
      });
      return;
    }

    socket.join(roomId);
    socket.data.roomId = roomId;

    const updated = getRoomParticipants(roomId);
    console.log(
      `📞 ${socket.data.userName} joined room ${roomId} (${updated.length}/2)`
    );

    socket.emit("room-joined", { roomId, participants: updated });

    if (updated.length === 2) {
      const caller = updated[0].socketId;
      io.to(roomId).emit("ready-for-call", {
        creator: caller,
        participants: updated,
      });
    }
  });

  socket.on("leave-room", ({ roomId }) => {
    if (!roomId) return;
    socket.leave(roomId);
    if (socket.data.roomId === roomId) {
      socket.data.roomId = null;
    }
    socket.to(roomId).emit("user-disconnected", {
      userId: socket.data.userId,
      name: socket.data.userName,
    });
  });

  socket.on("offer", (data) => {
    if (data?.roomId && socket.data.roomId === data.roomId) {
      socket.to(data.roomId).emit("offer", {
        offer: data.offer,
        from: socket.data.userName,
      });
    }
  });

  socket.on("answer", (data) => {
    if (data?.roomId && socket.data.roomId === data.roomId) {
      socket.to(data.roomId).emit("answer", {
        answer: data.answer,
        from: socket.data.userName,
      });
    }
  });

  socket.on("candidate", (data) => {
    if (data?.roomId && socket.data.roomId === data.roomId) {
      socket.to(data.roomId).emit("candidate", { candidate: data.candidate });
    }
  });

  socket.on("send-message", (data) => {
    if (!data?.roomId || socket.data.roomId !== data.roomId) return;
    const text = String(data.text || "").trim();
    if (!text) return;
    io.to(data.roomId).emit("receive-message", {
      from: socket.data.userName,
      userId: socket.data.userId,
      text: text.slice(0, 1000),
      time: Date.now(),
    });
  });

  socket.on("disconnect", () => {
    if (socket.data.roomId) {
      socket.to(socket.data.roomId).emit("user-disconnected", {
        userId: socket.data.userId,
        name: socket.data.userName,
      });
    }
    console.log("❌ User disconnected:", socket.id);
  });
});

// ---------- START SERVER ----------
const PORT = process.env.PORT || 5000;
server.listen(PORT, () =>
  console.log(`🚀 Server & Socket.IO running on port ${PORT}`)
);
