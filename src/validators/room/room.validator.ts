import { z } from "zod";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export const createDmSchema = z.object({
  userId: objectId,
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(50),
  memberIds: z
    .array(objectId)
    .min(1, "Add at least one member")
    .max(49, "A group can have at most 50 members"),
});

export const roomIdParamSchema = z.object({
  id: objectId,
});

export type CreateGroupInput = z.infer<typeof createGroupSchema>;
