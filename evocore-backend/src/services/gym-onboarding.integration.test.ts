import { randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "../lib/prisma";
import { authRoutes } from "../routes/auth.routes";
import { gymRoutes } from "../routes/gym.routes";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";

const JWT_SECRET = "evocore-gym-onboarding-postgres-integration-secret";

let server: Server;
let baseUrl: string;
let ownerUserId = "";
let gymId = "";

async function apiRequest(path: string, init: RequestInit = {}) {
  return fetch(`${baseUrl}${path}`, init);
}

describe("PostgreSQL integration: gym owner onboarding", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/auth", authRoutes);
    app.use("/gyms", gymRoutes);
    app.use(errorMiddleware);

    server = await new Promise<Server>((resolve) => {
      const listeningServer = app.listen(0, () => resolve(listeningServer));
    });
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  }, 30_000);

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    }

    try {
      if (ownerUserId) {
        await prisma.user.deleteMany({ where: { id: ownerUserId } });
      }
      if (gymId) {
        await prisma.gym.deleteMany({ where: { id: gymId } });
      }
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("creates the owner, gym membership and persisted login session atomically", async () => {
    const email = `gym-owner-${randomUUID()}@integration.evocore.test`;
    const response = await apiRequest("/auth/register-gym", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ownerName: "Integration Gym Owner",
        email,
        password: "strong-owner-password-123",
        gymName: "Integration Owner Gym",
      }),
    });

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.user).toMatchObject({
      name: "Integration Gym Owner",
      email,
      role: "ADMIN",
      active: true,
    });
    expect(body.data.token).toEqual(expect.any(String));
    expect(body.data.gym).toMatchObject({
      name: "Integration Owner Gym",
      slug: expect.stringMatching(/^integration-owner-gym-[a-f0-9]{6}$/),
    });

    ownerUserId = body.data.user.id;
    gymId = body.data.gym.id;

    const persisted = await prisma.user.findUnique({
      where: { id: ownerUserId },
      select: {
        role: true,
        active: true,
        gyms: { select: { id: true } },
        sessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
        },
      },
    });

    expect(persisted).toMatchObject({
      role: "ADMIN",
      active: true,
      gyms: [{ id: gymId }],
    });
    expect(persisted?.sessions).toHaveLength(1);

    const decoded = jwt.verify(body.data.token, JWT_SECRET, {
      algorithms: ["HS256"],
    }) as jwt.JwtPayload;
    expect(decoded.id).toBe(ownerUserId);
    expect(decoded.sid).toBe(persisted?.sessions[0].id);

    const profileResponse = await apiRequest("/gyms/me", {
      headers: { authorization: `Bearer ${body.data.token}` },
    });
    expect(profileResponse.status).toBe(200);
    expect((await profileResponse.json()).data).toMatchObject({
      id: gymId,
      name: "Integration Owner Gym",
      slug: body.data.gym.slug,
    });

    const duplicateResponse = await apiRequest("/auth/register-gym", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ownerName: "Another Owner",
        email,
        password: "strong-owner-password-123",
        gymName: "Duplicate Owner Gym",
      }),
    });
    expect(duplicateResponse.status).toBe(409);
    expect(await duplicateResponse.json()).toMatchObject({
      success: false,
      code: "EMAIL_ALREADY_EXISTS",
    });

    expect(
      await prisma.gym.count({ where: { name: "Duplicate Owner Gym" } })
    ).toBe(0);
  }, 30_000);
});
