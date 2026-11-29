import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { env } from "../config/env.js";
import { Room } from "../models/room/room.model.js";
import { verifyToken } from "../utils/jwt.js";
import type { serializeMessage, serializeRoom } from "../utils/serializers.js";
import { z } from "zod";

export type MessagePayload = ReturnType<typeof serializeMessage>;
export type RoomPayload = ReturnType<typeof serializeRoom>;

export interface TypingPayload {
  roomId: string;
  userId: string;
}
export interface ServerToClientEvents {
  "message:new": (message: MessagePayload) => void;
  "room:new": (room: RoomPayload) => void;
  "typing:start": (payload: TypingPayload) => void;
  "typing:stop": (payload: TypingPayload) => void;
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

    try {
      await socket.join(userChannel(userId));

      const rooms = await Room.find({ members: userId }).select("_id");
      await socket.join(rooms.map((room) => roomChannel(room.id)));
    } catch (error) {
      console.error("Socket setup failed:", error);
      socket.disconnect(true);
    }
  });

  return io;
}
