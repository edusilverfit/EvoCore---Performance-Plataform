import { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/AppError";
import type { UserRole } from "./auth.middleware";

export function authorize(roles: readonly UserRole[]) {
  return (
    req: Request,
    _res: Response,
    next: NextFunction
  ) => {
    const user = req.user;

    if (!user) {
      return next(
        new AppError("Não autenticado.", 401, "AUTHENTICATION_REQUIRED")
      );
    }

    if (!roles.some((role) => role === user.role)) {
      return next(new AppError("Acesso negado.", 403, "ACCESS_DENIED"));
    }

    return next();
  };
}
