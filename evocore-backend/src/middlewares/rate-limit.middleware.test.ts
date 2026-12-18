import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { createRateLimiter } from "./rate-limit.middleware";

function createRequest(ip: string) {
  return {
    ip,
    socket: { remoteAddress: ip },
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
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-18T12:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("allows requests until the configured limit is reached", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      message: "Too many requests",
    });
    const next = vi.fn() as unknown as NextFunction;

    limiter(createRequest("192.0.2.10"), createResponse(), next);
    limiter(createRequest("192.0.2.10"), createResponse(), next);

    expect(next).toHaveBeenCalledTimes(2);
  });

  it("rejects requests over the limit and returns retry information", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      message: "Login throttled",
      code: "LOGIN_RATE_LIMITED",
    });
    const next = vi.fn() as unknown as NextFunction;
    const response = createResponse();

    limiter(createRequest("192.0.2.11"), createResponse(), next);
    limiter(createRequest("192.0.2.11"), response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(response.statusCode).toBe(429);
    expect(response.body).toMatchObject({
      success: false,
      code: "LOGIN_RATE_LIMITED",
      message: "Login throttled",
    });
    expect(response.headers.get("Retry-After")).toBe("60");
    expect(response.headers.get("X-RateLimit-Remaining")).toBe("0");
  });

  it("tracks clients independently", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      message: "Too many requests",
    });
    const next = vi.fn() as unknown as NextFunction;

    limiter(createRequest("192.0.2.12"), createResponse(), next);
    limiter(createRequest("192.0.2.13"), createResponse(), next);

    expect(next).toHaveBeenCalledTimes(2);
  });

  it("resets a client's bucket after the fixed window", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 1,
      message: "Too many requests",
    });
    const next = vi.fn() as unknown as NextFunction;

    limiter(createRequest("192.0.2.14"), createResponse(), next);
    limiter(createRequest("192.0.2.14"), createResponse(), next);

    vi.advanceTimersByTime(60_001);
    limiter(createRequest("192.0.2.14"), createResponse(), next);

    expect(next).toHaveBeenCalledTimes(2);
  });

  it("rejects invalid limiter configuration", () => {
    expect(() =>
      createRateLimiter({
        windowMs: 0,
        maxRequests: 5,
        message: "Invalid",
      })
    ).toThrow("windowMs must be a positive integer.");
  });
});
