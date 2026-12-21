import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export const USER_ROLES = ["ADMIN", "INSTRUCTOR", "STUDENT"] as const;
export type UserRole = (typeof USER_ROLES)[number];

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
    typeof decoded.sid !== "string" ||
    decoded.sid.trim().length === 0 ||
    !isUserRole(decoded.role)
  ) {
    return next(new AppError("Token inválido.", 401, "INVALID_TOKEN"));
  }

  let user: { id: string; role: string; active: boolean; gyms: { id: string }[] } | null;

  try {
    user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: { id: true, role: true, active: true, gyms: { select: { id: true } } },
    });
  } catch (error) {
    return next(error);
  }

  if (!user || !user.active || !isUserRole(user.role)) {
    return next(
      new AppError("Sessão inválida ou conta inativa.", 401, "INVALID_TOKEN")
    );
  }

  let session: { id: string } | null;
  try {
    session = await prisma.userSession.findFirst({
      where: {
        id: decoded.sid,
        userId: user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
  } catch (error) {
    return next(error);
  }

  if (!session) {
    return next(new AppError("Sessão inválida ou encerrada.", 401, "SESSION_REVOKED"));
  }

  // Resolve tenant membership from the database; never trust the client header alone.
  const requestedGymId = req.headers["x-gym-id"];
  if (Array.isArray(requestedGymId) || (requestedGymId && (requestedGymId.length > 100 || requestedGymId.trim() !== requestedGymId))) {
    return next(new AppError("Contexto de academia inválido.", 400, "INVALID_GYM_CONTEXT"));
  }

  let accessibleGymIds = (user.gyms ?? []).map((gym) => gym.id);

  try {
    if (user.role === "INSTRUCTOR") {
      const instructor = await prisma.instructor.findUnique({
        where: { userId: user.id },
        select: { gymId: true },
      });
      accessibleGymIds = instructor?.gymId ? [instructor.gymId] : [];
    } else if (user.role === "STUDENT") {
      const student = await prisma.student.findUnique({
        where: { userId: user.id },
        select: { gymId: true },
      });
      accessibleGymIds = student?.gymId ? [student.gymId] : [];
    }
  } catch (error) {
    return next(error);
  }

  if (user.role === "ADMIN" && accessibleGymIds.length === 0) {
    return next(
      new AppError(
        "Sua conta ainda não está vinculada a uma academia. Conclua o cadastro ou solicite a vinculação ao responsável.",
        403,
        "GYM_NOT_ASSOCIATED"
      )
    );
  }

  let activeGymId: string | null = null;
  if (requestedGymId) {
    if (!accessibleGymIds.includes(requestedGymId)) {
      return next(new AppError("Você não possui acesso a esta academia.", 403, "GYM_ACCESS_DENIED"));
    }
    activeGymId = requestedGymId;
  } else if (accessibleGymIds.length === 1) {
    activeGymId = accessibleGymIds[0];
  } else if (accessibleGymIds.length > 1) {
    return next(new AppError("Selecione a academia para continuar.", 409, "GYM_CONTEXT_REQUIRED"));
  }

  // Accounts without a gym remain in compatibility mode during the staged migration.
  // Tenant-scoped data access will be enabled only after legacy records are backfilled.
  req.user = {
    id: user.id,
    role: user.role,
    sessionId: session.id,
  };
  req.tenant = activeGymId ? { gymId: activeGymId } : undefined;

  return next();
}
