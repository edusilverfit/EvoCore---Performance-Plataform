import { Request, Response, NextFunction } from "express";
import { AppError } from "../errors/AppError";

export function authorize(roles: string[]) {
  return (
    req: Request,
    _res: Response,
    next: NextFunction
  ) => {

    const user = (req as Request & { user?: { role: string } }).user;

    if (!user) {
      return next(new AppError("Não autenticado.", 401, "AUTHENTICATION_REQUIRED"));
    }

    if (!roles.includes(user.role)) {
      return next(new AppError("Acesso negado.", 403, "ACCESS_DENIED"));
    }

    next();
  };
}