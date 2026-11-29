import type { UserDocument } from "../models/user/user.model.js";
import type { Types } from "mongoose";
import type { MessageDocument } from "../models/message/message.model.js";

// What a user sees about THEMSELVES
export function serializeSelf(user: UserDocument) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    avatar: user.avatar,
  };
}

// What anyone else is allowed to see
export function serializeUser(user: UserDocument) {
  return {
    id: user.id,
    username: user.username,
    avatar: user.avatar,
  };
}

interface PopulatedRoom {
  id: string;
  name: string;
  isGroup: boolean;
  members: UserDocument[];
  lastMessage: MessageDocument | null;
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

// A DM has no name of its own: it takes the other person's name and photo
export function serializeRoom(
  room: PopulatedRoom,
  viewerId: string,
  unreadCount = 0,
) {
  const partner = room.isGroup
    ? undefined
    : room.members.find((member) => member.id !== viewerId);

  return {
    id: room.id,
    isGroup: room.isGroup,
    name: partner ? partner.username : room.name,
    avatar: partner ? partner.avatar : "",
    members: room.members.map(serializeUser),
    lastMessage: room.lastMessage
      ? {
          id: room.lastMessage.id,
          content: room.lastMessage.content,
          senderId: room.lastMessage.sender.toString(),
          createdAt: room.lastMessage.createdAt,
        }
      : null,
    unreadCount,
    createdBy: room.createdBy.toString(),
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}
interface MessageWithSender {
  id: string;
  room: Types.ObjectId;
  sender: UserDocument;
  content: string;
  readBy: { user: Types.ObjectId; readAt: Date }[];
  createdAt: Date;
}

export function serializeMessage(message: MessageWithSender) {
  return {
    id: message.id,
    roomId: message.room.toString(),
    sender: serializeUser(message.sender),
    content: message.content,
    readBy: message.readBy.map((receipt) => ({
      userId: receipt.user.toString(),
      readAt: receipt.readAt,
    })),
    createdAt: message.createdAt,
  };
}
