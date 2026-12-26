import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response } from "express";
import { ZodError } from "zod";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  revoke: vi.fn(),
  revokeAll: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
  registerPublicStudent: vi.fn(),
}));

vi.mock("../services/AuthService", () => ({
  AuthService: class {
    login = mocks.login;
  },
}));

vi.mock("../services/GymOnboardingService", () => ({
  GymOnboardingService: class {},
}));

vi.mock("../services/PasswordRecoveryService", () => ({
  PasswordRecoveryService: {
    requestPasswordReset: mocks.requestPasswordReset,
    resetPassword: mocks.resetPassword,
  },
}));

vi.mock("../services/SessionService", () => ({
  SessionService: {
    revoke: mocks.revoke,
    revokeAll: mocks.revokeAll,
    create: vi.fn(),
  },
}));

vi.mock("../services/student/register-public-student.service", () => ({
  registerPublicStudentService: mocks.registerPublicStudent,
}));

import { AuthController } from "./auth.controller";

describe("AuthController.login", () => {
  const controller = new AuthController();
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.login.mockResolvedValue({ token: "signed-token" });
    mocks.revoke.mockResolvedValue(true);
    mocks.revokeAll.mockResolvedValue(2);
    mocks.requestPasswordReset.mockResolvedValue(undefined);
    mocks.resetPassword.mockResolvedValue(undefined);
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


describe("AuthController.logout", () => {
  const controller = new AuthController();
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.revoke.mockResolvedValue(true);
    mocks.revokeAll.mockResolvedValue(2);
  });

  it("revokes only the authenticated session and returns a generic success response", async () => {
    const request = {
      user: { id: "user-1", role: "STUDENT", sessionId: "session-1" },
    } as Request;

    await controller.logout(request, response);

    expect(mocks.revoke).toHaveBeenCalledWith("session-1", "user-1");
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ success: true });
  });

  it("keeps logout idempotent when the current session was already revoked", async () => {
    mocks.revoke.mockResolvedValue(false);
    const request = {
      user: { id: "user-1", role: "STUDENT", sessionId: "session-1" },
    } as Request;

    await controller.logout(request, response);

    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ success: true });
  });

  it("revokes all active sessions belonging to the authenticated user", async () => {
    const request = {
      user: { id: "user-1", role: "ADMIN", sessionId: "session-1" },
    } as Request;

    await controller.logoutAll(request, response);

    expect(mocks.revokeAll).toHaveBeenCalledWith("user-1");
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ success: true });
  });

  it("rejects logout without authenticated session context", async () => {
    await expect(controller.logout({} as Request, response)).rejects.toMatchObject({
      statusCode: 401,
      code: "AUTHENTICATION_REQUIRED",
    });
    expect(mocks.revoke).not.toHaveBeenCalled();
  });
});


describe("AuthController password recovery", () => {
  const controller = new AuthController();
  const response = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
  } as unknown as Response;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requestPasswordReset.mockResolvedValue(undefined);
    mocks.resetPassword.mockResolvedValue(undefined);
  });

  it("returns the same generic message for password reset requests", async () => {
    await controller.requestPasswordReset(
      { body: { email: " PERSON@EXAMPLE.TEST " } } as Request,
      response
    );

    expect(mocks.requestPasswordReset).toHaveBeenCalledWith("person@example.test");
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({
      success: true,
      message: "Se o endereço estiver cadastrado, você receberá instruções para redefinir sua senha.",
    });
  });

  it("rejects invalid email input before requesting a reset", async () => {
    await expect(
      controller.requestPasswordReset(
        { body: { email: "invalid" } } as Request,
        response
      )
    ).rejects.toBeInstanceOf(ZodError);

    expect(mocks.requestPasswordReset).not.toHaveBeenCalled();
  });

  it("resets a password using the submitted single-use token", async () => {
    await controller.resetPassword(
      {
        body: {
          token: "a".repeat(64),
          newPassword: "new-password-123",
        },
      } as Request,
      response
    );

    expect(mocks.resetPassword).toHaveBeenCalledWith(
      "a".repeat(64),
      "new-password-123"
    );
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({
      success: true,
      message: "Senha redefinida com sucesso. Entre novamente com sua nova senha.",
    });
  });

  it("rejects weak and oversized replacement passwords", async () => {
    for (const newPassword of ["short", "a".repeat(73)]) {
      await expect(
        controller.resetPassword(
          { body: { token: "b".repeat(64), newPassword } } as Request,
          response
        )
      ).rejects.toBeInstanceOf(ZodError);
    }

    expect(mocks.resetPassword).not.toHaveBeenCalled();
  });
});
