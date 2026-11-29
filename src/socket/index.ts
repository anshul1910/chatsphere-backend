import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env.js";
import { Room } from "../models/room/room.model.js";
import { verifyToken } from "../utils/jwt.js";
import type { serializeMessage, serializeRoom } from "../utils/serializers.js";
import { z } from "zod";
import { addConnection, onlineAmong, removeConnection } from "./presence.js";

export type MessagePayload = ReturnType<typeof serializeMessage>;
export type RoomPayload = ReturnType<typeof serializeRoom>;

export interface TypingPayload {
  roomId: string;
  userId: string;
}

export interface ReadPayload {
  roomId: string;
  userId: string;
  upToMessageId: string;
  readAt: string;
}

export interface ServerToClientEvents {
  "message:new": (message: MessagePayload) => void;
  "room:new": (room: RoomPayload) => void;
  "typing:start": (payload: TypingPayload) => void;
  "typing:stop": (payload: TypingPayload) => void;
  "presence:snapshot": (payload: { onlineUserIds: string[] }) => void;
  "presence:update": (payload: { userId: string; online: boolean }) => void;
  "messages:read": (payload: ReadPayload) => void;
}

export interface ClientToServerEvents {
  "typing:start": (payload: { roomId: string }) => void;
  "typing:stop": (payload: { roomId: string }) => void;
}

interface SocketData {
  userId: string;
}

type AppServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  Record<never, never>,
  SocketData
>;

let io: AppServer | null = null;

export const roomChannel = (roomId: string) => `room:${roomId}`;
export const userChannel = (userId: string) => `user:${userId}`;

export function getIO(): AppServer {
  if (!io) throw new Error("Socket.io has not been initialised");
  return io;
}

const typingSchema = z.object({
  roomId: z.string().regex(/^[a-f\d]{24}$/i),
});

async function announceOffline(userId: string): Promise<void> {
  try {
    const rooms = await Room.find({ members: userId }).select("_id");
    if (rooms.length === 0) return;

    getIO()
      .to(rooms.map((room) => roomChannel(room.id)))
      .emit("presence:update", { userId, online: false });
  } catch (error) {
    console.error("Presence broadcast failed:", error);
  }
}

export function initSocket(httpServer: HttpServer): AppServer {
  io = new Server(httpServer, {
    cors: { origin: env.CLIENT_URL, credentials: true },
  });

  io.use((socket, next) => {
    const token: unknown = socket.handshake.auth.token;
    if (typeof token !== "string") {
      next(new Error("Authentication required"));
      return;
    }
    try {
      socket.data.userId = verifyToken(token).userId;
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", async (socket) => {
    const { userId } = socket.data;

    const relayTyping =
      (event: "typing:start" | "typing:stop") => (payload: unknown) => {
        const parsed = typingSchema.safeParse(payload);
        if (!parsed.success) return;

        const channel = roomChannel(parsed.data.roomId);
        if (!socket.rooms.has(channel)) return;

        socket.to(channel).emit(event, { roomId: parsed.data.roomId, userId });
      };

    socket.on("typing:start", relayTyping("typing:start"));
    socket.on("typing:stop", relayTyping("typing:stop"));

    let tracked = false;
    socket.on("disconnect", () => {
      if (!tracked) return;
      removeConnection(userId, socket.id, () => void announceOffline(userId));
    });

    try {
      await socket.join(userChannel(userId));

      const rooms = await Room.find({ members: userId }).select("_id members");
      const channels = rooms.map((room) => roomChannel(room.id));
      await socket.join(channels);

      if (!socket.connected) return;

      tracked = true;
      const becameOnline = addConnection(userId, socket.id);
      if (becameOnline && channels.length > 0) {
        socket.to(channels).emit("presence:update", { userId, online: true });
      }

      const peerIds = new Set(
        rooms.flatMap((room) => room.members.map(String)),
      );
      peerIds.delete(userId);
      socket.emit("presence:snapshot", {
        onlineUserIds: onlineAmong([...peerIds]),
      });
    } catch (error) {
      console.error("Socket setup failed:", error);
      socket.disconnect(true);
    }
  });

  return io;
}
