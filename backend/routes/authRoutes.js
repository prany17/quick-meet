import express from "express";
import {
  registerUser,
  loginUser,
  logoutUser,
  getMe,
  heartbeat,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/logout", protect, logoutUser);
router.get("/me", protect, getMe);
router.post("/heartbeat", protect, heartbeat);

export default router;
