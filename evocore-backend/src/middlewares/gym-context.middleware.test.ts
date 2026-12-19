import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";
import { requireGymContext } from "./gym-context.middleware";

vi.mock("../lib/prisma", () => ({
  prisma: { gymMembership: { findFirst: vi.fn() } },
}));

describe("requireGymContext", () => {
  let req: Request;
  let next: NextFunction;

  beforeEach(() => {
    req = { headers: {}, user: { id: "user-1", role: "ADMIN" } } as Request;
    next = vi.fn() as unknown as NextFunction;
  });

  afterEach(() => vi.clearAllMocks());

  it("requires an authenticated identity", async () => {
    req.user = undefined;
    await requireGymContext(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
    expect(prisma.gymMembership.findFirst).not.toHaveBeenCalled();
  });

  it("requires an explicit gym slug", async () => {
    await requireGymContext(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ code: "GYM_CONTEXT_REQUIRED" }));
    expect(prisma.gymMembership.findFirst).not.toHaveBeenCalled();
  });

  it("resolves only an active membership in an active gym", async () => {
    req.headers["x-gym-slug"] = "  minha-academia ";
    vi.mocked(prisma.gymMembership.findFirst).mockResolvedValue({
      id: "membership-1",
      gymId: "gym-1",
      role: "INSTRUCTOR",
      gym: { id: "gym-1", name: "Minha Academia", slug: "minha-academia" },
    } as never);

    await requireGymContext(req, {} as Response, next);

    expect(prisma.gymMembership.findFirst).toHaveBeenCalledWith({
      where: {
        userId: "user-1",
        status: "ACTIVE",
        gym: { slug: "minha-academia", active: true },
      },
      select: {
        id: true,
        gymId: true,
        role: true,
        gym: { select: { id: true, name: true, slug: true } },
      },
    });
    expect(req.gym).toEqual({
      id: "gym-1",
      name: "Minha Academia",
      slug: "minha-academia",
      membershipId: "membership-1",
      role: "INSTRUCTOR",
    });
    expect(next).toHaveBeenCalledWith();
  });

  it("denies users without an active membership instead of falling back to global role", async () => {
    req.headers["x-gym-slug"] = "outra-academia";
    vi.mocked(prisma.gymMembership.findFirst).mockResolvedValue(null as never);

    await requireGymContext(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 404,
      code: "GYM_ACCESS_NOT_FOUND",
    }));
    expect(req.gym).toBeUndefined();
  });

  it("forwards database errors", async () => {
    req.headers["x-gym-slug"] = "minha-academia";
    const error = new Error("database unavailable");
    vi.mocked(prisma.gymMembership.findFirst).mockRejectedValue(error);

    await requireGymContext(req, {} as Response, next);
    expect(next).toHaveBeenCalledWith(error);
  });
});
