import {
  Schema,
  model,
  type HydratedDocument,
  type InferSchemaType,
} from "mongoose";

const readReceiptSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    readAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    room: { type: Schema.Types.ObjectId, ref: "Room", required: true },
    sender: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true, trim: true, maxlength: 2000 },
    readBy: { type: [readReceiptSchema], default: [] },
  },
  { timestamps: true },
);

messageSchema.index({ room: 1, _id: -1 });

export type IMessage = InferSchemaType<typeof messageSchema>;
export type MessageDocument = HydratedDocument<IMessage>;
export const Message = model<IMessage>("Message", messageSchema);
