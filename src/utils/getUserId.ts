import type { Request } from "express";
import { AppError } from "./AppError.js";

export function getUserId(req: Request): string {
  if (!req.userId) throw new AppError(401, "Not authenticated");
  return req.userId;
}
