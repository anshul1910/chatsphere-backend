import type { Request, Response } from "express";
import { Room } from "../../models/room/room.model.js";
import { User, type UserDocument } from "../../models/user/user.model.js";
import { AppError } from "../../utils/AppError.js";
import { serializeRoom } from "../../utils/serializers.js";
import {
  createDmSchema,
  createGroupSchema,
  roomIdParamSchema,
} from "../../validators/room/room.validator.js";
import { getUserId } from "../../utils/getUserId.js";
import type { MessageDocument } from "../../models/message/message.model.js";
import { getIO, roomChannel, userChannel } from "../../socket/index.js";
import { isOnline } from "../../socket/presence.js";
import { getUnreadCounts } from "../../utils/unreadCounts.js";

type WithMembers = {
  members: UserDocument[];
  lastMessage: MessageDocument | null;
};

function announceNewRoom(
  room: Parameters<typeof serializeRoom>[0],
  creatorId: string,
): void {
  const io = getIO();

  for (const member of room.members) {
    io.in(userChannel(member.id)).socketsJoin(roomChannel(room.id));
    if (member.id === creatorId) continue;

    io.to(userChannel(member.id)).emit(
      "room:new",
      serializeRoom(room, member.id),
    );

    io.to(userChannel(member.id)).emit("presence:update", {
      userId: creatorId,
      online: true,
    });
    if (isOnline(member.id)) {
      io.to(userChannel(creatorId)).emit("presence:update", {
        userId: member.id,
        online: true,
      });
    }
  }
}

export async function createDm(req: Request, res: Response) {
  const me = getUserId(req);
  const { userId } = createDmSchema.parse(req.body);

  if (userId === me) {
    throw new AppError(400, "You cannot start a chat with yourself");
  }
  if (!(await User.exists({ _id: userId }))) {
    throw new AppError(404, "User not found");
  }

  const dmKey = [me, userId].sort().join("_");
  const existed = await Room.exists({ dmKey });

  const room = await Room.findOneAndUpdate(
    { dmKey },
    { $setOnInsert: { isGroup: false, members: [me, userId], createdBy: me } },
    { upsert: true, new: true },
  ).populate<WithMembers>(["members", "lastMessage"]);

  if (!room) throw new AppError(500, "Could not open the chat");

  if (!existed) announceNewRoom(room, me);

  const counts = await getUnreadCounts([room.id], me);
  res.json({
    success: true,
    room: serializeRoom(room, me, counts.get(room.id) ?? 0),
  });
}

export async function createGroup(req: Request, res: Response) {
  const me = getUserId(req);
  const { name, memberIds } = createGroupSchema.parse(req.body);

  const others = [...new Set(memberIds)].filter((id) => id !== me);
  if (others.length < 1) {
    throw new AppError(400, "Add at least one other member");
  }

  const found = await User.countDocuments({ _id: { $in: others } });
  if (found !== others.length) {
    throw new AppError(400, "One or more users do not exist");
  }

  const created = await Room.create({
    name,
    isGroup: true,
    members: [me, ...others],
    createdBy: me,
  });
  const room = await created.populate<WithMembers>(["members", "lastMessage"]);

  announceNewRoom(room, me);

  res.status(201).json({ success: true, room: serializeRoom(room, me) });
}

export async function listMyRooms(req: Request, res: Response) {
  const me = getUserId(req);

  const rooms = await Room.find({ members: me })
    .sort({ updatedAt: -1 })
    .populate<WithMembers>(["members", "lastMessage"]);

  const counts = await getUnreadCounts(
    rooms.map((room) => room.id),
    me,
  );

  res.json({
    success: true,
    rooms: rooms.map((room) =>
      serializeRoom(room, me, counts.get(room.id) ?? 0),
    ),
  });
}

export async function getRoomById(req: Request, res: Response) {
  const me = getUserId(req);
  const { id } = roomIdParamSchema.parse(req.params);

  const room = await Room.findOne({
    _id: id,
    members: me,
  }).populate<WithMembers>(["members", "lastMessage"]);
  if (!room) throw new AppError(404, "Room not found");

  const counts = await getUnreadCounts([room.id], me);
  res.json({
    success: true,
    room: serializeRoom(room, me, counts.get(room.id) ?? 0),
  });
}
