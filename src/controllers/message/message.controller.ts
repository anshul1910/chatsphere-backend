import type { Request, Response } from "express";
import { Message } from "../../models/message/message.model.js";
import { Room } from "../../models/room/room.model.js";
import type { UserDocument } from "../../models/user/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { getUserId } from "../../utils/getUserId.js";
import { serializeMessage } from "../../utils/serializers.js";
import {
  listMessagesQuerySchema,
  roomIdParamSchema,
  sendMessageSchema,
} from "../../validators/message/message.validator.js";
import { getIO, roomChannel } from "../../socket/index.js";

type WithSender = { sender: UserDocument };

async function assertMember(roomId: string, userId: string): Promise<void> {
  const isMember = await Room.exists({ _id: roomId, members: userId });
  if (!isMember) throw new AppError(404, "Room not found");
}

export async function sendMessage(req: Request, res: Response) {
  const me = getUserId(req);
  const { roomId } = roomIdParamSchema.parse(req.params);
  const { content } = sendMessageSchema.parse(req.body);

  await assertMember(roomId, me);

  const created = await Message.create({ room: roomId, sender: me, content });

  await Room.updateOne({ _id: roomId }, { lastMessage: created._id });

  const populated = await created.populate<WithSender>("sender");
  const message = serializeMessage(populated);

  getIO().to(roomChannel(roomId)).emit("message:new", message);

  res.status(201).json({ success: true, message });
}

export async function listMessages(req: Request, res: Response) {
  const me = getUserId(req);
  const { roomId } = roomIdParamSchema.parse(req.params);
  const { before, limit } = listMessagesQuerySchema.parse(req.query);

  await assertMember(roomId, me);

  const filter = before
    ? { room: roomId, _id: { $lt: before } }
    : { room: roomId };

  const page = await Message.find(filter)
    .sort({ _id: -1 })
    .limit(limit + 1)
    .populate<WithSender>("sender");

  const hasMore = page.length > limit;
  const messages = page.slice(0, limit).reverse();

  res.json({
    success: true,
    messages: messages.map(serializeMessage),
    hasMore,
  });
}

export async function markRoomRead(req: Request, res: Response) {
  const me = getUserId(req);
  const { roomId } = roomIdParamSchema.parse(req.params);

  await assertMember(roomId, me);

  const latest = await Message.findOne({ room: roomId })
    .sort({ _id: -1 })
    .select("_id");

  if (!latest) {
    res.json({ success: true });
    return;
  }

  const readAt = new Date();

  const result = await Message.updateMany(
    {
      room: roomId,
      _id: { $lte: latest._id },
      sender: { $ne: me },
      "readBy.user": { $ne: me },
    },
    { $push: { readBy: { user: me, readAt } } },
  );

  if (result.modifiedCount > 0) {
    getIO().to(roomChannel(roomId)).emit("messages:read", {
      roomId,
      userId: me,
      upToMessageId: latest.id,
      readAt: readAt.toISOString(),
    });
  }

  res.json({ success: true });
}
