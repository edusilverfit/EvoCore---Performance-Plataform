import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { ZodError } from "zod";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
}));

vi.mock("../services/AuthService", () => ({
  AuthService: class {
    login = mocks.login;
  },
}));

vi.mock("../services/GymOnboardingService", () => ({
  GymOnboardingService: class {},
}));

import { AuthController } from "./auth.controller";

describe("AuthController.login", () => {
  const controller = new AuthController();
  const response = { json: vi.fn() } as unknown as Response;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.login.mockResolvedValue({ token: "signed-token" });
  });

  it("validates the email and password before calling the authentication service", async () => {
    const request = {
      body: { email: "not-an-email", password: "valid-password" },
    } as Request;

    await expect(controller.login(request, response)).rejects.toBeInstanceOf(ZodError);
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("rejects missing and non-string credentials as validation errors", async () => {
    for (const body of [{}, { email: "user@example.test" }, { email: "user@example.test", password: 123456 }]) {
      await expect(
        controller.login({ body } as Request, response)
      ).rejects.toBeInstanceOf(ZodError);
    }

    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("rejects passwords longer than bcrypt's 72-byte input limit", async () => {
    const request = {
      body: { email: "user@example.test", password: "a".repeat(73) },
    } as Request;

    await expect(controller.login(request, response)).rejects.toBeInstanceOf(ZodError);
    expect(mocks.login).not.toHaveBeenCalled();
  });

  it("passes validated credentials to the authentication service", async () => {
    await controller.login(
      {
        body: { email: "user@example.test", password: "valid-password" },
      } as Request,
      response
    );

    expect(mocks.login).toHaveBeenCalledWith(
      "user@example.test",
      "valid-password"
    );
    expect(response.json).toHaveBeenCalledWith({ token: "signed-token" });
  });
});
