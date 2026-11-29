import type { UserDocument } from "../models/user/user.model.js";
import type { Types } from "mongoose";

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
  createdBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

// A DM has no name of its own: it takes the other person's name and photo
export function serializeRoom(room: PopulatedRoom, viewerId: string) {
  const partner = room.isGroup
    ? undefined
    : room.members.find((member) => member.id !== viewerId);

  return {
    id: room.id,
    isGroup: room.isGroup,
    name: partner ? partner.username : room.name,
    avatar: partner ? partner.avatar : "",
    members: room.members.map(serializeUser),
    createdBy: room.createdBy.toString(),
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };
}
