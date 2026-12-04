import type { Request } from "express";
import { AppError } from "../errors/AppError";

export function getAuthenticatedUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) {
    throw new AppError(
      "Usuário autenticado não identificado.",
      401,
      "AUTHENTICATION_REQUIRED"
    );
  }

  return userId;
}
