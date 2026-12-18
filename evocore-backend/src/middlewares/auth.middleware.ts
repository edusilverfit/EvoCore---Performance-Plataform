import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export const USER_ROLES = ["ADMIN", "INSTRUCTOR", "STUDENT"] as const;
export type UserRole = (typeof USER_ROLES)[number];

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: UserRole;
      };
    }
  }
}

function isUserRole(role: unknown): role is UserRole {
  return typeof role === "string" && USER_ROLES.some((value) => value === role);
}

export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return next(
      new AppError("Token não informado.", 401, "AUTHENTICATION_REQUIRED")
    );
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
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

  let decoded: string | jwt.JwtPayload;

  try {
    decoded = jwt.verify(parts[1], jwtSecret, {
      algorithms: ["HS256"],
    });
  } catch {
    return next(
      new AppError("Token inválido ou expirado.", 401, "INVALID_TOKEN")
    );
  }

  if (
    typeof decoded === "string" ||
    typeof decoded.id !== "string" ||
    decoded.id.trim().length === 0 ||
    !isUserRole(decoded.role)
  ) {
    return next(new AppError("Token inválido.", 401, "INVALID_TOKEN"));
  }

  let user: { id: string; role: UserRole; active: boolean } | null;

  try {
    user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, role: true, active: true },
    });
  } catch (error) {
    return next(error);
  }

  if (!user || !user.active) {
    return next(
      new AppError("Sessão inválida ou conta inativa.", 401, "INVALID_TOKEN")
    );
  }

  // Use the current database role so role changes take effect immediately.
  req.user = {
    id: user.id,
    role: user.role,
  };

  return next();
}
