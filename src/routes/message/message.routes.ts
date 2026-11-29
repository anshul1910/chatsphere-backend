import { Router } from "express";
import {
  listMessages,
  markRoomRead,
  sendMessage,
} from "../../controllers/message/message.controller.js";
import { requireAuth } from "../../middleware/auth.js";

const router = Router({ mergeParams: true });

router.use(requireAuth);

router.get("/", listMessages);
router.post("/", sendMessage);
router.post("/read", markRoomRead);

export default router;
