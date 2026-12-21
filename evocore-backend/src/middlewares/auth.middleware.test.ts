import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import { prisma } from "../lib/prisma";
import { authMiddleware } from "./auth.middleware";

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
    },
    userSession: {
      findFirst: vi.fn(),
    },
    instructor: { findUnique: vi.fn() },
    student: { findUnique: vi.fn() },
  },
}));

describe("authMiddleware", () => {
  let req: Request;
  let next: NextFunction;

  const secret = "test-secret";

  const createToken = (
    payload: Record<string, unknown>,
    options?: jwt.SignOptions
  ) => jwt.sign({ ...payload, sid: "session-1" }, secret, options);

  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", secret);

    req = {
      headers: {},
    } as Request;

    next = vi.fn() as unknown as NextFunction;

    vi.mocked(prisma.userSession.findFirst).mockResolvedValue({ id: "session-1" } as never);
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      role: "ADMIN",
      active: true,
      gyms: [{ id: "gym-1" }],
    } as never);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.clearAllMocks();
  });

  it("rejects when authorization header is missing", async () => {
    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
      })
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejects when authorization scheme is invalid", async () => {
    req.headers.authorization = "Basic token123";

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects a bearer header containing extra values", async () => {
    req.headers.authorization = "Bearer token123 extra";

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_TOKEN" })
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejects when token is missing", async () => {
    req.headers.authorization = "Bearer";

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects when JWT_SECRET is not configured", async () => {
    vi.stubEnv("JWT_SECRET", "");
    req.headers.authorization = "Bearer token123";

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        code: "AUTH_CONFIGURATION_ERROR",
      })
    );
  });

  it("authenticates successfully with a valid token and active user", async () => {
    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: "user-1" },
      select: { id: true, role: true, active: true, gyms: { select: { id: true } } },
    });
    expect(req.user).toEqual({
      id: "user-1",
      role: "ADMIN",
      sessionId: "session-1",
    });
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects an authenticated account with no tenant association", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      role: "ADMIN",
      active: true,
      gyms: [],
    } as never);
    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 403, code: "GYM_NOT_ASSOCIATED" })
    );
    expect(req.user).toBeUndefined();
    expect(next).not.toHaveBeenCalledWith();
  });

  it("uses the current database role instead of a stale token role", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      role: "INSTRUCTOR",
      active: true,
      gyms: [],
    } as never);
    vi.mocked(prisma.instructor.findUnique).mockResolvedValue({ gymId: "gym-1" } as never);

    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(req.user).toEqual({
      id: "user-1",
      role: "INSTRUCTOR",
      sessionId: "session-1",
    });
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects a valid JWT without a persisted session id", async () => {
    const token = jwt.sign({ id: "user-1", role: "ADMIN" }, secret);
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: "INVALID_TOKEN" })
    );
    expect(prisma.userSession.findFirst).not.toHaveBeenCalled();
  });

  it("rejects a revoked or missing persisted session", async () => {
    vi.mocked(prisma.userSession.findFirst).mockResolvedValue(null as never);
    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(prisma.userSession.findFirst).toHaveBeenCalledWith({
      where: {
        id: "session-1",
        userId: "user-1",
        revokedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
      select: { id: true },
    });
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: "SESSION_REVOKED" })
    );
  });

  it("rejects a token with a string payload", async () => {
    const token = jwt.sign("invalid-payload", secret);
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_TOKEN" })
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a token without an id", async () => {
    const token = createToken({ role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_TOKEN" })
    );
  });

  it("rejects a token containing an unsupported role", async () => {
    const token = createToken({ id: "user-1", role: "SUPERUSER" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_TOKEN" })
    );
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an expired token", async () => {
    const token = createToken(
      { id: "user-1", role: "ADMIN" },
      { expiresIn: "-1s" }
    );
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_TOKEN" })
    );
  });

  it("rejects a token signed with an unsupported algorithm", async () => {
    const token = jwt.sign(
      { id: "user-1", role: "ADMIN" },
      secret,
      { algorithm: "HS512" }
    );
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ code: "INVALID_TOKEN" })
    );
  });

  it("rejects a token when the user no longer exists", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue(null as never);
    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: "INVALID_TOKEN" })
    );
  });

  it("rejects a token when the account has been deactivated", async () => {
    vi.mocked(prisma.user.findUnique).mockResolvedValue({
      id: "user-1",
      role: "ADMIN",
      active: false,
    } as never);
    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, code: "INVALID_TOKEN" })
    );
  });

  it("forwards database errors to the error handler", async () => {
    const databaseError = new Error("Database unavailable");
    vi.mocked(prisma.user.findUnique).mockRejectedValue(databaseError);
    const token = createToken({ id: "user-1", role: "ADMIN" });
    req.headers.authorization = `Bearer ${token}`;

    await authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(databaseError);
  });
});
