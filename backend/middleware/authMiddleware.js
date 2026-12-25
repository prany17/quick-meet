import jwt from "jsonwebtoken";
import User from "../models/User.js";

// How long a session stays locked without a heartbeat/request
export const SESSION_TIMEOUT_MS = 2 * 60 * 1000;

export const isSessionActive = (user) => {
  if (!user.activeSessionId || !user.lastSeenAt) return false;
  return Date.now() - new Date(user.lastSeenAt).getTime() < SESSION_TIMEOUT_MS;
};

export const verifyTokenAndSession = async (token) => {
  const decoded = jwt.verify(token, process.env.JWT_SECRET);
  const user = await User.findById(decoded.id).select("-password");
  if (!user) return null;

  if (!decoded.sid || user.activeSessionId !== decoded.sid) {
    return null;
  }

  // Refresh lastSeenAt at most every 15s to reduce DB writes
  const now = Date.now();
  if (!user.lastSeenAt || now - new Date(user.lastSeenAt).getTime() > 15000) {
    user.lastSeenAt = new Date(now);
    await user.save();
  }

  return user;
};

export const protect = async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  const token = authHeader.split(" ")[1];
  try {
    const user = await verifyTokenAndSession(token);
    if (!user) {
      return res
        .status(401)
        .json({ message: "Session expired or signed out. Please log in again." });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ message: "Not authorized, invalid token" });
  }
};
