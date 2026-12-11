import { describe, it, expect } from "vitest";
import type { Request } from "express";
import { getAuthenticatedUserId } from "./get-authenticated-user-id";

describe("getAuthenticatedUserId", () => {
  it("returns the authenticated user ID", () => {
    const req = {
      user: {
        id: "user-123",
        role: "ADMIN",
      },
    } as Request;

    expect(getAuthenticatedUserId(req)).toBe("user-123");
  });

  it("throws an error when the user is not authenticated", () => {
    const req = {} as Request;

    expect(() => getAuthenticatedUserId(req)).toThrow(
      "Usuário autenticado não identificado."
    );
  });

  it("throws an authentication error when the user ID is empty", () => {
    const req = {
      user: {
        id: "",
        role: "ADMIN",
      },
    } as Request;

    expect(() => getAuthenticatedUserId(req)).toThrow(
      expect.objectContaining({
        statusCode: 401,
        code: "AUTHENTICATION_REQUIRED",
      })
    );
  });
});