import { Types } from "mongoose";
import { Message } from "../models/message/message.model.js";

export async function getUnreadCounts(
  roomIds: string[],
  userId: string,
): Promise<Map<string, number>> {
  if (roomIds.length === 0) return new Map();

  const me = new Types.ObjectId(userId);

  const rows = await Message.aggregate<{ _id: Types.ObjectId; count: number }>([
    {
      $match: {
        room: { $in: roomIds.map((id) => new Types.ObjectId(id)) },
        sender: { $ne: me },
        "readBy.user": { $ne: me },
      },
    },
    { $group: { _id: "$room", count: { $sum: 1 } } },
  ]);

  return new Map(rows.map((row) => [row._id.toString(), row.count]));
}
