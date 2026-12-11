import { describe, it, expect, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";
import { authorize } from "./authorize.middleware";

describe("authorize middleware", () => {
  const response = {} as Response;

  it("rejects when the user is not authenticated", () => {
    const req = {
      user: undefined,
    } as Request;

    const next = vi.fn();

    authorize(["ADMIN"])(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
      })
    );
  });

  it("rejects when the user does not have permission", () => {
    const req = {
      user: {
        id: "user-1",
        role: "STUDENT",
      },
    } as Request;

    const next = vi.fn();

    authorize(["ADMIN", "INSTRUCTOR"])(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        code: "ACCESS_DENIED",
      })
    );
  });

  it("allows access when the user has the required role", () => {
    const req = {
      user: {
        id: "user-1",
        role: "ADMIN",
      },
    } as Request;

    const next = vi.fn();

    authorize(["ADMIN"])(req, response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it("allows access when the user has one of the permitted roles", () => {
    const req = {
      user: {
        id: "user-2",
        role: "INSTRUCTOR",
      },
    } as Request;

    const next = vi.fn();

    authorize(["ADMIN", "INSTRUCTOR"])(req, response, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next).toHaveBeenCalledWith();
  });

  it("rejects access when the permitted roles list is empty", () => {
    const req = {
      user: {
        id: "user-1",
        role: "ADMIN",
      },
    } as Request;

    const next = vi.fn();

    authorize([])(req, response, next);

    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 403,
        code: "ACCESS_DENIED",
      })
    );
  });
});