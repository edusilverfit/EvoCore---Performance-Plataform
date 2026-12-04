import { Request, Response, NextFunction }
from "express";

import jwt from "jsonwebtoken";
import { AppError } from "../errors/AppError";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: string;
      };
    }
  }
}

export function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const authHeader =
    req.headers.authorization;

  if (!authHeader) {
    return next(new AppError("Token não informado.", 401, "AUTHENTICATION_REQUIRED"));
  }

  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    return next(new AppError("Token inválido.", 401, "INVALID_TOKEN"));
  }

  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return next(
      new AppError(
        "Serviço de autenticação indisponível.",
        500,
        "AUTH_CONFIGURATION_ERROR"
      )
    );
  }

  try {
    const decoded =
      jwt.verify(
        token,
        jwtSecret
      );

    if (
      typeof decoded === "string" ||
      typeof decoded.id !== "string" ||
      typeof decoded.role !== "string"
    ) {
      return next(new AppError("Token inválido.", 401, "INVALID_TOKEN"));
    }

    req.user = {
      id: decoded.id,
      role: decoded.role
    };

    next();
  } catch {
    return next(new AppError("Token inválido ou expirado.", 401, "INVALID_TOKEN"));
  }
}