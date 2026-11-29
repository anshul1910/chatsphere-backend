import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const roomSchema = new Schema(
  {
    name: { type: String, trim: true, maxlength: 50, default: "" },
    isGroup: { type: Boolean, required: true, default: false },
    members: [{ type: Schema.Types.ObjectId, ref: "User", required: true }],
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    lastMessage: { type: Schema.Types.ObjectId, ref: "Message", default: null },
    dmKey: { type: String, unique: true, sparse: true },
  },
  { timestamps: true },
);

roomSchema.index({ members: 1, updatedAt: -1 });

export type IRoom = InferSchemaType<typeof roomSchema>;
export type RoomDocument = HydratedDocument<IRoom>;
export const Room = model<IRoom>("Room", roomSchema);
