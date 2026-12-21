import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "../lib/prisma";
import { authMiddleware } from "../middlewares/auth.middleware";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { authRoutes } from "../routes/auth.routes";
import { createPersistedIntegrationSession } from "../utils/integration-session";

const JWT_SECRET = "evocore-session-revocation-integration-secret";

let server: Server;
let baseUrl: string;
let userId = "";
let gymId = "";
let sessionIds: string[] = [];

function createToken(sessionId: string) {
  return jwt.sign(
    { id: userId, role: "ADMIN", sid: sessionId },
    JWT_SECRET,
    { algorithm: "HS256", expiresIn: "10m" }
  );
}

async function request(path: string, token: string, method = "GET") {
  return fetch(`${baseUrl}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}` },
  });
}

describe("PostgreSQL integration: persisted session revocation", () => {
  beforeEach(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const gym = await prisma.gym.create({
      data: { name: `Session integration gym ${randomUUID()}` },
      select: { id: true },
    });
    gymId = gym.id;

    const user = await prisma.user.create({
      data: {
        name: "Session Integration Admin",
        email: `session-${randomUUID()}@integration.evocore.test`,
        password: "not-a-real-password-hash",
        role: "ADMIN",
        active: true,
        gyms: { connect: { id: gymId } },
      },
      select: { id: true },
    });
    userId = user.id;

    sessionIds = await Promise.all([
      createPersistedIntegrationSession(userId),
      createPersistedIntegrationSession(userId),
    ]);

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/auth", authRoutes);
    app.get("/protected", authMiddleware, (_req, res) => {
      res.status(200).json({ success: true });
    });
    app.use(errorMiddleware);

    server = await new Promise<Server>((resolve) => {
      const listeningServer = app.listen(0, () => resolve(listeningServer));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 30_000);

  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
    }

    if (userId) await prisma.user.deleteMany({ where: { id: userId } });
    if (gymId) await prisma.gym.deleteMany({ where: { id: gymId } });
    userId = "";
    gymId = "";
    sessionIds = [];
    vi.unstubAllEnvs();
  }, 30_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("revokes only the logged-out session and rejects its JWT on subsequent requests", async () => {
    const [loggedOutToken, retainedToken] = sessionIds.map(createToken);

    const logoutResponse = await request("/auth/logout", loggedOutToken, "POST");
    expect(logoutResponse.status).toBe(200);

    const revokedSessionResponse = await request("/protected", loggedOutToken);
    expect(revokedSessionResponse.status).toBe(401);
    expect(await revokedSessionResponse.json()).toMatchObject({
      success: false,
      code: "SESSION_REVOKED",
    });

    const retainedSessionResponse = await request("/protected", retainedToken);
    expect(retainedSessionResponse.status).toBe(200);

    const sessions = await prisma.userSession.findMany({
      where: { id: { in: sessionIds } },
      orderBy: { id: "asc" },
      select: { id: true, revokedAt: true },
    });
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((session) => session.revokedAt !== null)).toHaveLength(1);
  });

  it("revokes every active session on logout-all and rejects all their JWTs", async () => {
    const tokens = sessionIds.map(createToken);

    const logoutResponse = await request("/auth/logout-all", tokens[0], "POST");
    expect(logoutResponse.status).toBe(200);

    for (const token of tokens) {
      const response = await request("/protected", token);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({
        success: false,
        code: "SESSION_REVOKED",
      });
    }

    const activeSessions = await prisma.userSession.count({
      where: { userId, revokedAt: null },
    });
    expect(activeSessions).toBe(0);
  });
});
