import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { prisma } from "../lib/prisma";
import { createRateLimiter } from "./rate-limit.middleware";

vi.mock("../lib/prisma", () => ({
  prisma: { $queryRaw: vi.fn(), $executeRaw: vi.fn() },
}));

function createRequest(ip: string, body: Record<string, unknown> = {}) {
  return {
    ip,
    socket: { remoteAddress: ip },
    body,
  } as Request;
}

function createResponse() {
  const response = {
    headers: new Map<string, string>(),
    statusCode: 200,
    body: undefined as unknown,
    setHeader(name: string, value: string) {
      this.headers.set(name, value);
      return this;
    },
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: unknown) {
      this.body = body;
      return this;
    },
  };

  return response as unknown as Response & {
    headers: Map<string, string>;
    statusCode: number;
    body: unknown;
  };
}

describe("createRateLimiter", () => {
  let counts: Map<string, number>;
  const windowStart = new Date("2026-12-18T12:00:00.000Z");

  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", "test-secret");
    vi.useFakeTimers();
    vi.setSystemTime(windowStart);
    counts = new Map();
    vi.mocked(prisma.$queryRaw).mockImplementation((async (...args: unknown[]) => {
      const key = String(args[1]);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return [{ count, window_started_at: windowStart }] as never;
    }) as never);
    vi.mocked(prisma.$executeRaw).mockResolvedValue(0);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("allows requests until the configured limit is reached", async () => {
    const limiter = createRateLimiter({
      scope: "test",
      windowMs: 60_000,
      maxRequests: 2,
      message: "Too many requests",
    });
    const next = vi.fn() as unknown as NextFunction;

    await limiter(createRequest("192.0.2.10"), createResponse(), next);
    await limiter(createRequest("192.0.2.10"), createResponse(), next);

    expect(next).toHaveBeenCalledTimes(2);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(2);
  });

  it("rejects requests over the configured limit and returns retry information", async () => {
    const limiter = createRateLimiter({
      scope: "test",
      windowMs: 60_000,
      maxRequests: 1,
      message: "Login throttled",
      code: "LOGIN_RATE_LIMITED",
    });
    const next = vi.fn() as unknown as NextFunction;
    const response = createResponse();

    await limiter(createRequest("192.0.2.11"), createResponse(), next);
    await limiter(createRequest("192.0.2.11"), response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(response.statusCode).toBe(429);
    expect(response.body).toMatchObject({ success: false, code: "LOGIN_RATE_LIMITED" });
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("tracks clients independently using different hashed bucket keys", async () => {
    const limiter = createRateLimiter({
      scope: "test",
      windowMs: 60_000,
      maxRequests: 1,
      message: "Too many requests",
    });
    const next = vi.fn() as unknown as NextFunction;

    await limiter(createRequest("192.0.2.12"), createResponse(), next);
    await limiter(createRequest("192.0.2.13"), createResponse(), next);

    expect(next).toHaveBeenCalledTimes(2);
    const firstKey = vi.mocked(prisma.$queryRaw).mock.calls[0][1];
    const secondKey = vi.mocked(prisma.$queryRaw).mock.calls[1][1];
    expect(firstKey).not.toEqual(secondKey);
  });

  it("limits a login identifier across different client IP addresses", async () => {
    const limiter = createRateLimiter({
      scope: "test-login",
      windowMs: 60_000,
      maxRequests: 1,
      message: "Login throttled",
      keyGenerator: (req) => [
        `ip:${req.ip}`,
        `email:${String(req.body.email).trim().toLowerCase()}`,
      ],
    });
    const next = vi.fn() as unknown as NextFunction;
    const blockedResponse = createResponse();

    await limiter(createRequest("192.0.2.15", { email: "person@example.test" }), createResponse(), next);
    await limiter(createRequest("192.0.2.16", { email: " PERSON@example.test " }), blockedResponse, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(blockedResponse.statusCode).toBe(429);
  });

  it("fails closed when PostgreSQL cannot enforce the limit", async () => {
    vi.mocked(prisma.$queryRaw).mockRejectedValue(new Error("database unavailable"));
    const limiter = createRateLimiter({
      scope: "test",
      windowMs: 60_000,
      maxRequests: 2,
      message: "Too many requests",
    });
    const next = vi.fn() as unknown as NextFunction;
    const response = createResponse();

    await limiter(createRequest("192.0.2.14"), response, next);

    expect(response.statusCode).toBe(503);
    expect(response.body).toMatchObject({ code: "RATE_LIMIT_UNAVAILABLE" });
    expect(next).not.toHaveBeenCalled();
  });

  it("rejects invalid limiter configuration", () => {
    expect(() =>
      createRateLimiter({
        scope: "test",
        windowMs: 0,
        maxRequests: 5,
        message: "Invalid",
      })
    ).toThrow("windowMs must be a positive integer.");
  });
});
