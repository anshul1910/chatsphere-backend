import { Router } from "express";
import authRoutes from "./auth/auth.routes.js";
import userRoutes from "./user/user.routes.js";
import roomRoutes from "./room/room.routes.js";
import messageRoutes from "./message/message.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/rooms/:roomId/messages", messageRoutes);
router.use("/rooms", roomRoutes);
export default router;
