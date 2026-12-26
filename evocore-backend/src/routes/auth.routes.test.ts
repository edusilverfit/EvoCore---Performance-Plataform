import express from "express";
import type { Request, Response } from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const controllerMocks = vi.hoisted(() => ({
  register: vi.fn(),
  registerStudent: vi.fn(),
  registerGymOwner: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  requestPasswordReset: vi.fn(),
  resetPassword: vi.fn(),
}));

vi.mock("../controllers/auth.controller", () => ({
  AuthController: class {
    register = (req: Request, res: Response) => {
      controllerMocks.register(req, res);
      return res.status(201).json({ ok: true });
    };

    registerStudent = (req: Request, res: Response) => {
      controllerMocks.registerStudent(req, res);
      return res.status(201).json({
        success: true,
        data: { user: { role: "STUDENT" } },
      });
    };

    registerGymOwner = (req: Request, res: Response) => {
      controllerMocks.registerGymOwner(req, res);
      return res.status(201).json({ success: true, data: { user: { role: "ADMIN" }, gym: { slug: "studio-demo" }, token: "token" } });
    };

    login = (req: Request, res: Response) => {
      controllerMocks.login(req, res);
      return res.status(200).json({ token: "token" });
    };

    logout = (req: Request, res: Response) => {
      controllerMocks.logout(req, res);
      return res.status(200).json({ success: true });
    };

    logoutAll = (req: Request, res: Response) => {
      controllerMocks.logoutAll(req, res);
      return res.status(200).json({ success: true });
    };

    requestPasswordReset = (req: Request, res: Response) => {
      controllerMocks.requestPasswordReset(req, res);
      return res.status(200).json({ success: true });
    };

    resetPassword = (req: Request, res: Response) => {
      controllerMocks.resetPassword(req, res);
      return res.status(200).json({ success: true });
    };
  },
}));

vi.mock("../lib/prisma", () => ({
  prisma: {},
}));

vi.mock("../middlewares/rate-limit.middleware", () => {
  const allowRequest = (_req: Request, _res: Response, next: () => void) => {
    next();
  };

  return {
    adminAccountRateLimiter: allowRequest,
    loginRateLimiter: allowRequest,
    publicRegistrationRateLimiter: allowRequest,
    passwordResetRequestRateLimiter: allowRequest,
    passwordResetConfirmRateLimiter: allowRequest,
  };
});

import { authRoutes } from "./auth.routes";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";

let server: Server;
let baseUrl: string;

beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", "auth-routes-test-secret");
  vi.clearAllMocks();

  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.use("/auth", authRoutes);
  app.use(errorMiddleware);

  server = await new Promise<Server>((resolve) => {
    const listeningServer = app.listen(0, () => resolve(listeningServer));
  });

  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  vi.unstubAllEnvs();
});

describe("authentication routes", () => {
  it("allows unauthenticated users to request student account creation", async () => {
    const response = await fetch(`${baseUrl}/auth/register-student`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Ana Silva",
        email: "ana@example.test",
        password: "strong-password-123",
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      success: true,
      data: { user: { role: "STUDENT" } },
    });
    expect(controllerMocks.registerStudent).toHaveBeenCalledOnce();
  });

  it("allows a gym owner to register without an existing session", async () => {
    const response = await fetch(baseUrl + "/auth/register-gym", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ownerName: "Eduardo Silva", email: "owner@example.test", password: "strong-password-123", gymName: "Studio Demo" }),
    });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ success: true, data: { user: { role: "ADMIN" }, gym: { slug: "studio-demo" }, token: "token" } });
    expect(controllerMocks.registerGymOwner).toHaveBeenCalledOnce();
  });

  it("keeps privileged account registration protected by an admin session", async () => {
    const response = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "New Admin",
        email: "new-admin@example.test",
        password: "strong-password-123",
        role: "ADMIN",
      }),
    });

    expect(response.status).toBe(401);
    expect(controllerMocks.register).not.toHaveBeenCalled();
  });
});


describe("logout routes", () => {
  it("requires an authenticated session for single-session logout", async () => {
    const response = await fetch(`${baseUrl}/auth/logout`, { method: "POST" });

    expect(response.status).toBe(401);
    expect(controllerMocks.logout).not.toHaveBeenCalled();
  });

  it("requires an authenticated session for logout-all", async () => {
    const response = await fetch(`${baseUrl}/auth/logout-all`, { method: "POST" });

    expect(response.status).toBe(401);
    expect(controllerMocks.logoutAll).not.toHaveBeenCalled();
  });
});


describe("password recovery routes", () => {
  it("exposes an unauthenticated forgot-password request endpoint", async () => {
    const response = await fetch(`${baseUrl}/auth/forgot-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "person@example.test" }),
    });

    expect(response.status).toBe(200);
    expect(controllerMocks.requestPasswordReset).toHaveBeenCalledOnce();
  });

  it("exposes an unauthenticated reset-password confirmation endpoint", async () => {
    const response = await fetch(`${baseUrl}/auth/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        token: "a".repeat(64),
        newPassword: "new-password-123",
      }),
    });

    expect(response.status).toBe(200);
    expect(controllerMocks.resetPassword).toHaveBeenCalledOnce();
  });
});
