import { Router } from "express";
import {
  createDm,
  createGroup,
  getRoomById,
  listMyRooms,
} from "../../controllers/room/room.controller.js";
import { requireAuth } from "../../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.post("/dm", createDm);
router.post("/group", createGroup);
router.get("/", listMyRooms);
router.get("/:id", getRoomById);

export default router;
