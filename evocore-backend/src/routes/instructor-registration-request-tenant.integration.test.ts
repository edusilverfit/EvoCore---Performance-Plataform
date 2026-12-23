import { randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "../lib/prisma";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { instructorRegistrationRequestRoutes } from "../routes/instructor-registration-request.routes";
import { createPersistedIntegrationSession, getPersistedIntegrationSessionId } from "../utils/integration-session";

const JWT_SECRET = "evocore-instructor-request-tenant-integration-secret";
let server: Server;
let baseUrl = "";
let gymAId = "";
let gymBId = "";
let adminAId = "";
let adminBId = "";
let requestAId = "";
let requestBId = "";

function tokenFor(userId: string) {
  return jwt.sign(
    { id: userId, role: "ADMIN", sid: getPersistedIntegrationSessionId(userId) },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: "5m" }
  );
}

async function apiRequest(path: string, userId: string, method = "GET") {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${tokenFor(userId)}` },
  });
}

describe("PostgreSQL integration: instructor registration tenant isolation", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Tenant A ${randomUUID()}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Tenant B ${randomUUID()}` }, select: { id: true } }),
    ]);
    gymAId = gymA.id;
    gymBId = gymB.id;

    const [adminA, adminB] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Tenant A Admin",
          email: `tenant-a-${randomUUID()}@integration.evocore.test`,
          password: "not-a-real-password-hash",
          role: "ADMIN",
          gyms: { connect: { id: gymAId } },
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Tenant B Admin",
          email: `tenant-b-${randomUUID()}@integration.evocore.test`,
          password: "not-a-real-password-hash",
          role: "ADMIN",
          gyms: { connect: { id: gymBId } },
        },
        select: { id: true },
      }),
    ]);
    adminAId = adminA.id;
    adminBId = adminB.id;
    await Promise.all([
      createPersistedIntegrationSession(adminAId),
      createPersistedIntegrationSession(adminBId),
    ]);

    const [requestA, requestB] = await Promise.all([
      prisma.instructorRegistrationRequest.create({
        data: {
          name: "Instructor A",
          email: `instructor-a-${randomUUID()}@integration.evocore.test`,
          specialty: "Strength",
          gymId: gymAId,
        },
        select: { id: true },
      }),
      prisma.instructorRegistrationRequest.create({
        data: {
          name: "Instructor B",
          email: `instructor-b-${randomUUID()}@integration.evocore.test`,
          specialty: "Conditioning",
          gymId: gymBId,
        },
        select: { id: true },
      }),
    ]);
    requestAId = requestA.id;
    requestBId = requestB.id;

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/instructor-registration-requests", instructorRegistrationRequestRoutes);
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
      const requestIds = [requestAId, requestBId].filter(Boolean);
      if (requestIds.length) {
        await prisma.instructorRegistrationRequest.deleteMany({ where: { id: { in: requestIds } } });
      }
      const userIds = [adminAId, adminBId].filter(Boolean);
      if (userIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      const gymIds = [gymAId, gymBId].filter(Boolean);
      if (gymIds.length) {
        await prisma.gym.deleteMany({ where: { id: { in: gymIds } } });
      }
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("lists only requests belonging to the authenticated gym", async () => {
    const responseA = await apiRequest("/instructor-registration-requests", adminAId);
    const responseB = await apiRequest("/instructor-registration-requests", adminBId);

    expect(responseA.status).toBe(200);
    expect(responseB.status).toBe(200);

    const bodyA = await responseA.json();
    const bodyB = await responseB.json();
    expect(bodyA.data.map((request: { id: string }) => request.id)).toContain(requestAId);
    expect(bodyA.data.map((request: { id: string }) => request.id)).not.toContain(requestBId);
    expect(bodyB.data.map((request: { id: string }) => request.id)).toContain(requestBId);
    expect(bodyB.data.map((request: { id: string }) => request.id)).not.toContain(requestAId);
  });

  it("prevents an admin from another gym from rejecting a foreign request", async () => {
    const response = await apiRequest(
      `/instructor-registration-requests/${requestAId}/reject`,
      adminBId,
      "PATCH"
    );

    expect(response.status).toBe(404);
    const persisted = await prisma.instructorRegistrationRequest.findUnique({
      where: { id: requestAId },
      select: { status: true, gymId: true },
    });
    expect(persisted).toEqual({ status: "PENDING", gymId: gymAId });
  });

  it("allows an admin to reject a request in their own gym", async () => {
    const response = await apiRequest(
      `/instructor-registration-requests/${requestBId}/reject`,
      adminBId,
      "PATCH"
    );

    expect(response.status).toBe(200);
    const persisted = await prisma.instructorRegistrationRequest.findUnique({
      where: { id: requestBId },
      select: { status: true, gymId: true },
    });
    expect(persisted).toEqual({ status: "REJECTED", gymId: gymBId });
  });
});
