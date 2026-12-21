import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userSessionFindFirst: vi.fn(),
  instructorFindUnique: vi.fn(),
  studentFindUnique: vi.fn(),
  queryRaw: vi.fn(),
  backupRunFindFirst: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    userSession: { findFirst: mocks.userSessionFindFirst },
    instructor: { findUnique: mocks.instructorFindUnique },
    student: { findUnique: mocks.studentFindUnique },
    $queryRaw: mocks.queryRaw,
    backupRun: { findFirst: mocks.backupRunFindFirst },
  },
}));

import { operationsRoutes } from "./operations.routes";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";

const JWT_SECRET = "operations-health-test-secret";
let server: Server;
let baseUrl: string;

function token(role: "ADMIN" | "INSTRUCTOR" | "STUDENT" = "ADMIN") {
  return jwt.sign({ id: "user-1", role, sid: "session-1" }, JWT_SECRET, {
    algorithm: "HS256",
  });
}

beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", JWT_SECRET);
  vi.stubEnv("BACKUP_ENCRYPTION_KEY", "test-key");
  vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.example.test");
  vi.stubEnv("AWS_REGION", "us-east-2");
  vi.stubEnv("AWS_ACCESS_KEY_ID", "test-access-key");
  vi.stubEnv("AWS_SECRET_ACCESS_KEY", "test-secret");
  vi.stubEnv("BACKUP_S3_BUCKET", "private-backups");
  vi.stubEnv("BACKUP_ALERT_EMAIL", "ops@example.test");

  mocks.userFindUnique.mockResolvedValue({
    id: "user-1",
    role: "ADMIN",
    active: true,
    gyms: [{ id: "gym-1" }],
  });
  mocks.userSessionFindFirst.mockResolvedValue({ id: "session-1" });
  mocks.instructorFindUnique.mockResolvedValue(null);
  mocks.studentFindUnique.mockResolvedValue(null);
  mocks.queryRaw.mockResolvedValue([{ "?column?": 1 }]);
  mocks.backupRunFindFirst.mockResolvedValue(null);

  const app = express();
  app.use(requestIdMiddleware);
  app.use("/api/operations", operationsRoutes);
  app.use(errorMiddleware);
  server = await new Promise<Server>((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

});

afterEach(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("operations health endpoint", () => {
  it("requires an authenticated session", async () => {
    const response = await fetch(`${baseUrl}/api/operations/health`);
    expect(response.status).toBe(401);
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("restricts operational details to administrators", async () => {
    mocks.userFindUnique.mockResolvedValue({
      id: "user-1",
      role: "INSTRUCTOR",
      active: true,
      gyms: [],
    });
    mocks.instructorFindUnique.mockResolvedValue({ gymId: "gym-1" });

    const response = await fetch(`${baseUrl}/api/operations/health`, {
      headers: { authorization: `Bearer ${token("INSTRUCTOR")}` },
    });

    expect(response.status).toBe(403);
    expect(mocks.queryRaw).not.toHaveBeenCalled();
  });

  it("returns database and backup health without exposing secrets", async () => {
    const response = await fetch(`${baseUrl}/api/operations/health`, {
      headers: { authorization: `Bearer ${token()}` },
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      success: true,
      data: {
        database: { status: "available" },
        backup: {
          encryptionConfigured: true,
          remoteStorageConfigured: true,
          alertEmailConfigured: true,
        },
      },
    });
    expect(JSON.stringify(body)).not.toContain("test-secret");
    expect(JSON.stringify(body)).not.toContain("test-access-key");
    expect(JSON.stringify(body)).not.toContain("private-backups");
    expect(body.data.status).toBe("degraded"); // Scheduler is disabled in this isolated route test.
  });

  it("uses persisted backup history after process state is empty", async () => {
    const finishedAt = new Date();
    mocks.backupRunFindFirst
      .mockResolvedValueOnce({
        id: "run-1",
        status: "SUCCEEDED",
        startedAt: new Date(finishedAt.getTime() - 1200),
        finishedAt,
        attemptCount: 2,
        durationMs: 1200,
      })
      .mockResolvedValueOnce({ finishedAt });

    const response = await fetch(`${baseUrl}/api/operations/health`, {
      headers: { authorization: `Bearer ${token()}` },
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.backup.status).toBe("succeeded");
    expect(body.data.backup.lastSuccessAt).toBe(finishedAt.toISOString());
    expect(body.data.backup.attempt).toBe(2);
  });

  it("restores the latest failure timestamp from persistent history after restart", async () => {
    const successAt = new Date();
    const failureAt = new Date(successAt.getTime() - 60_000);
    mocks.backupRunFindFirst
      .mockResolvedValueOnce({
        id: "run-success",
        status: "SUCCEEDED",
        startedAt: new Date(successAt.getTime() - 1200),
        finishedAt: successAt,
        attemptCount: 1,
        durationMs: 1200,
      })
      .mockResolvedValueOnce({ finishedAt: successAt })
      .mockResolvedValueOnce({ finishedAt: failureAt });

    const response = await fetch(`${baseUrl}/api/operations/health`, {
      headers: { authorization: `Bearer ${token()}` },
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.backup.status).toBe("succeeded");
    expect(body.data.backup.lastSuccessAt).toBe(successAt.toISOString());
    expect(body.data.backup.lastFailureAt).toBe(failureAt.toISOString());
  });

  it("marks a persisted backup run stuck in RUNNING for over two hours as degraded", async () => {
    const staleStartedAt = new Date(Date.now() - 3 * 60 * 60 * 1000);
    mocks.backupRunFindFirst
      .mockResolvedValueOnce({
        id: "run-stuck",
        status: "RUNNING",
        startedAt: staleStartedAt,
        finishedAt: null,
        attemptCount: 1,
        durationMs: null,
      })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const response = await fetch(`${baseUrl}/api/operations/health`, {
      headers: { authorization: `Bearer ${token()}` },
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data.status).toBe("degraded");
    expect(body.data.backup.status).toBe("failed");
    expect(body.data.notes).toContain(
      "Uma execução de backup permaneceu em andamento por mais de duas horas e foi sinalizada como falha presumida."
    );
  });

  it("reports database degradation without leaking the database error", async () => {
    mocks.queryRaw.mockRejectedValue(new Error("database-password-secret"));
    const response = await fetch(`${baseUrl}/api/operations/health`, {
      headers: { authorization: `Bearer ${token()}` },
    });
    const body = await response.json();

    expect(body.data.status).toBe("degraded");
    expect(body.data.database.status).toBe("unavailable");
    expect(JSON.stringify(body)).not.toContain("database-password-secret");
  });
});
