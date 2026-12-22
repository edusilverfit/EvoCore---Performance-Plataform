import { randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "../lib/prisma";
import { authRoutes } from "../routes/auth.routes";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import {
  createPersistedIntegrationSession,
  getPersistedIntegrationSessionId,
} from "../utils/integration-session";

const JWT_SECRET = "evocore-admin-user-tenant-integration-secret";

let server: Server;
let baseUrl: string;
let gymId = "";
let adminUserId = "";
const createdUserIds: string[] = [];

function createAdminToken() {
  return jwt.sign(
    { id: adminUserId, role: "ADMIN", sid: getPersistedIntegrationSessionId(adminUserId) },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: "5m" }
  );
}

async function apiRequest(path: string, body: unknown) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${createAdminToken()}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

describe("PostgreSQL integration: admin-created users inherit the active gym", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const gym = await prisma.gym.create({
      data: { name: `Admin registration gym ${randomUUID()}` },
      select: { id: true },
    });
    gymId = gym.id;

    const admin = await prisma.user.create({
      data: {
        name: "Tenant Admin",
        email: `tenant-admin-${randomUUID()}@integration.evocore.test`,
        password: "not-a-real-password-hash",
        role: "ADMIN",
        gyms: { connect: { id: gymId } },
      },
      select: { id: true },
    });
    adminUserId = admin.id;
    await createPersistedIntegrationSession(adminUserId);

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
  }, 30_000);

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    }

    try {
      const userIds = [...createdUserIds, adminUserId].filter(Boolean);
      if (userIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      if (gymId) {
        await prisma.gym.deleteMany({ where: { id: gymId } });
      }
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("creates an instructor profile attached to the authenticated gym", async () => {
    const response = await apiRequest("/auth/register", {
      name: "New Tenant Instructor",
      email: `new-instructor-${randomUUID()}@integration.evocore.test`,
      password: "strong-password-123",
      role: "INSTRUCTOR",
    });

    expect(response.status).toBe(201);
    const user = await response.json();
    createdUserIds.push(user.id);

    const instructor = await prisma.instructor.findUnique({
      where: { userId: user.id },
      select: { gymId: true },
    });

    expect(user.role).toBe("INSTRUCTOR");
    expect(instructor).toEqual({ gymId });
  });

  it("adds an additional admin to the authenticated gym membership", async () => {
    const response = await apiRequest("/auth/register", {
      name: "Additional Tenant Admin",
      email: `new-admin-${randomUUID()}@integration.evocore.test`,
      password: "strong-password-123",
      role: "ADMIN",
    });

    expect(response.status).toBe(201);
    const user = await response.json();
    createdUserIds.push(user.id);

    const persisted = await prisma.user.findUnique({
      where: { id: user.id },
      select: { role: true, gyms: { select: { id: true } } },
    });

    expect(persisted).toEqual({ role: "ADMIN", gyms: [{ id: gymId }] });
  });
});
