import type { Request, Response, NextFunction } from "express";
import { MembershipStatus } from "@prisma/client";
import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export async function requireGymContext(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  if (!req.user) {
    return next(new AppError("Não autenticado.", 401, "AUTHENTICATION_REQUIRED"));
  }

  const rawSlug = req.headers["x-gym-slug"];
  const slug = typeof rawSlug === "string" ? rawSlug.trim().toLowerCase() : "";

  if (!slug) {
    return next(new AppError("Informe a academia ativa no cabeçalho X-Gym-Slug.", 400, "GYM_CONTEXT_REQUIRED"));
  }

  try {
    const membership = await prisma.gymMembership.findFirst({
      where: {
        userId: req.user.id,
        status: MembershipStatus.ACTIVE,
        gym: { slug, active: true },
      },
      select: {
        id: true,
        gymId: true,
        role: true,
        gym: { select: { id: true, name: true, slug: true } },
      },
    });

    if (!membership) {
      return next(new AppError("Academia não encontrada ou acesso não autorizado.", 404, "GYM_ACCESS_NOT_FOUND"));
    }

    req.gym = {
      id: membership.gym.id,
      name: membership.gym.name,
      slug: membership.gym.slug,
      membershipId: membership.id,
      role: membership.role,
    };

    return next();
  } catch (error) {
    return next(error);
  }
}
