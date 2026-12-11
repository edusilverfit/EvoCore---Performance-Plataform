import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

import { authMiddleware } from "./auth.middleware";

describe("authMiddleware", () => {
  let req: Request;
  let next: NextFunction;

  const secret = "test-secret";

  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", secret);

    req = {
      headers: {},
    } as Request;

    next = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("rejects when authorization header is missing", () => {
    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
      })
    );
  });

  it("rejects when authorization scheme is invalid", () => {
    req.headers.authorization = "Basic token123";

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects when token is missing", () => {
    req.headers.authorization = "Bearer";

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects when JWT_SECRET is not configured", () => {
    vi.stubEnv("JWT_SECRET", "");

    req.headers.authorization = "Bearer token123";

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 500,
        code: "AUTH_CONFIGURATION_ERROR",
      })
    );
  });

  it("authenticates successfully with a valid token", () => {
    const token = jwt.sign(
      {
        id: "user-1",
        role: "ADMIN",
      },
      secret
    );

    req.headers.authorization = `Bearer ${token}`;

    authMiddleware(req, {} as Response, next);

    expect(req.user).toEqual({
      id: "user-1",
      role: "ADMIN",
    });

    expect(next).toHaveBeenCalledWith();
  });

  it("rejects a token with a string payload", () => {
    const token = jwt.sign("invalid-payload", secret);

    req.headers.authorization = `Bearer ${token}`;

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects a token without the required user information", () => {
    const token = jwt.sign(
      {
        role: "ADMIN",
      },
      secret
    );

    req.headers.authorization = `Bearer ${token}`;

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects an expired token", () => {
    const token = jwt.sign(
      {
        id: "user-1",
        role: "ADMIN",
      },
      secret,
      {
        expiresIn: "-1s",
      }
    );

    req.headers.authorization = `Bearer ${token}`;

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });

  it("rejects an invalid token", () => {
    req.headers.authorization = "Bearer invalid-token";

    authMiddleware(req, {} as Response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "INVALID_TOKEN",
      })
    );
  });
});