import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  userSessionFindFirst: vi.fn(),
  instructorFindUnique: vi.fn(),
  studentFindMany: vi.fn(),
  studentFindFirst: vi.fn(),
  studentFindUnique: vi.fn(),
  workoutFindFirst: vi.fn(),
  workoutFindUnique: vi.fn(),
  workoutFindMany: vi.fn(),
  workoutCreate: vi.fn(),
  auditLogCreate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: { findUnique: mocks.userFindUnique },
    userSession: { findFirst: mocks.userSessionFindFirst },
    instructor: { findUnique: mocks.instructorFindUnique, findFirst: mocks.instructorFindUnique },
    student: {
      findMany: mocks.studentFindMany,
      findFirst: mocks.studentFindFirst,
      findUnique: mocks.studentFindUnique,
    },
    workout: {
      findFirst: mocks.workoutFindFirst,
      findUnique: mocks.workoutFindUnique,
      findMany: mocks.workoutFindMany,
    },
    $transaction: mocks.transaction,
  },
}));

import { studentRoutes } from "./student.routes";
import { workoutRoutes } from "./workout.routes";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { authMiddleware } from "../middlewares/auth.middleware";

const JWT_SECRET = "security-boundary-test-secret";

let server: Server;
let baseUrl: string;

function createToken(userId: string, role: string) {
  return jwt.sign({ id: userId, role, sid: `session-${userId}` }, JWT_SECRET, {
    algorithm: "HS256",
  });
}

function setAuthenticatedUser(userId: string, role: string, gyms: string[] = []) {
  mocks.userFindUnique.mockResolvedValue({
    id: userId,
    role,
    active: true,
    gyms: gyms.map((id) => ({ id })),
  });
}

async function request(
  path: string,
  token?: string,
  init: RequestInit = {}
) {
  const headers = new Headers(init.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);

  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });
}

beforeEach(async () => {
  vi.stubEnv("JWT_SECRET", JWT_SECRET);

  mocks.userFindUnique.mockResolvedValue(null);
  mocks.userSessionFindFirst.mockImplementation(async ({ where }: {
    where: {
      id: string;
      userId: string;
      revokedAt: Date | null;
      expiresAt: { gt: Date };
    };
  }) => {
    const expectedUserId = where.id.replace(/^session-/, "");
    return where.userId === expectedUserId &&
      where.revokedAt === null &&
      where.expiresAt.gt instanceof Date
      ? { id: where.id }
      : null;
  });
  mocks.instructorFindUnique.mockResolvedValue(null);
  mocks.studentFindMany.mockResolvedValue([]);
  mocks.studentFindFirst.mockResolvedValue(null);
  mocks.studentFindUnique.mockResolvedValue(null);
  mocks.workoutFindFirst.mockResolvedValue(null);
  mocks.workoutFindUnique.mockResolvedValue(null);
  mocks.workoutFindMany.mockResolvedValue([]);

  const app = express();
  app.use(requestIdMiddleware);
  app.use(express.json());
  app.use("/students", studentRoutes);
  app.use("/workouts", workoutRoutes);
  app.get("/tenant-context", authMiddleware, (req, res) => res.json({ gymId: req.tenant?.gymId ?? null }));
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
  vi.clearAllMocks();
});

describe("HTTP security boundaries", () => {
  it("automatically selects the only gym linked to an administrator", async () => {
    setAuthenticatedUser("admin-a", "ADMIN", ["gym-a"]);
    const response = await request("/tenant-context", createToken("admin-a", "ADMIN"));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ gymId: "gym-a" });
  });

  it("blocks administrators without a gym before any tenant-scoped query can run", async () => {
    setAuthenticatedUser("admin-without-gym", "ADMIN");

    const response = await request(
      "/students",
      createToken("admin-without-gym", "ADMIN")
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "GYM_NOT_ASSOCIATED",
    });
    expect(mocks.studentFindMany).not.toHaveBeenCalled();
    expect(mocks.studentFindFirst).not.toHaveBeenCalled();
  });

  it("does not expose legacy null-tenant records to an administrator without a gym", async () => {
    setAuthenticatedUser("legacy-admin-a", "ADMIN");
    mocks.studentFindMany.mockResolvedValue([
      { id: "legacy-student", active: true, user: { name: "Registro legado" } },
    ]);

    const response = await request(
      "/students",
      createToken("legacy-admin-a", "ADMIN")
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      code: "GYM_NOT_ASSOCIATED",
    });
    expect(mocks.studentFindMany).not.toHaveBeenCalled();
  });

  it("requires an explicit gym context when an administrator belongs to multiple gyms", async () => {
    setAuthenticatedUser("admin-a", "ADMIN", ["gym-a", "gym-b"]);
    const response = await request("/tenant-context", createToken("admin-a", "ADMIN"));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: "GYM_CONTEXT_REQUIRED" });
  });

  it("rejects a requested gym that is not linked to the authenticated administrator", async () => {
    setAuthenticatedUser("admin-a", "ADMIN", ["gym-a"]);
    const response = await request("/tenant-context", createToken("admin-a", "ADMIN"), {
      headers: { "x-gym-id": "gym-victim" },
    });
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "GYM_ACCESS_DENIED" });
  });

  it("requires authentication before exposing protected resources", async () => {
    const response = await request("/workouts");

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
    });
    expect(mocks.workoutFindMany).not.toHaveBeenCalled();
  });

  it("blocks student roles from instructor-only workout endpoints", async () => {
    setAuthenticatedUser("student-user-1", "STUDENT");

    const response = await request(
      "/workouts",
      createToken("student-user-1", "STUDENT")
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "ACCESS_DENIED",
    });
    expect(mocks.workoutFindMany).not.toHaveBeenCalled();
  });

  it("allows an instructor to read their own workout", async () => {
    setAuthenticatedUser("instructor-user-a", "INSTRUCTOR");
    mocks.workoutFindFirst
      .mockResolvedValueOnce({ id: "workout-a", studentId: "student-a", instructorId: "instructor-a" })
      .mockResolvedValueOnce({ id: "workout-a", name: "Treino do instrutor A", exercises: [] });

    const response = await request(
      "/workouts/workout-a",
      createToken("instructor-user-a", "INSTRUCTOR")
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      data: { id: "workout-a", name: "Treino do instrutor A" },
    });
    expect(mocks.workoutFindFirst).toHaveBeenCalledWith({
      where: {
        id: "workout-a",
        student: { is: { gymId: null } },
        instructor: { is: { userId: "instructor-user-a", gymId: null } },
      },
      select: { id: true, studentId: true, instructorId: true },
    });
    expect(mocks.workoutFindFirst).toHaveBeenCalledTimes(2);
  });

  it("returns the same not-found response when an instructor requests another instructor's workout", async () => {
    setAuthenticatedUser("instructor-user-b", "INSTRUCTOR");
    mocks.workoutFindFirst.mockResolvedValue(null);

    const response = await request(
      "/workouts/workout-a",
      createToken("instructor-user-b", "INSTRUCTOR")
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "RESOURCE_NOT_FOUND",
      message: "Recurso não encontrado.",
    });
    // The resource detail query must not run after the ownership check fails.
    expect(mocks.workoutFindUnique).not.toHaveBeenCalled();
  });

  it("scopes instructor student listings to the authenticated instructor", async () => {
    setAuthenticatedUser("instructor-user-a", "INSTRUCTOR");
    mocks.studentFindMany.mockResolvedValue([
      { id: "student-a", active: true, user: { name: "Aluno A" } },
    ]);

    const response = await request(
      "/students",
      createToken("instructor-user-a", "INSTRUCTOR")
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      success: true,
      data: [{ id: "student-a", user: { name: "Aluno A" } }],
    });

    const query = mocks.studentFindMany.mock.calls[0][0];
    expect(query.where).toMatchObject({
      active: true,
      user: { is: { active: true } },
      OR: [
        {
          workouts: {
            some: { instructor: { is: { userId: "instructor-user-a", gymId: null } } },
          },
        },
        {
          assessments: {
            some: { instructor: { is: { userId: "instructor-user-a", gymId: null } } },
          },
        },
        {
          appointments: {
            some: { instructor: { is: { userId: "instructor-user-a", gymId: null } } },
          },
        },
      ],
    });
    expect(query.select.user.select).toEqual({ name: true });
    expect(query.select.user.select).not.toHaveProperty("password");
  });

  it("uses the current database role instead of an elevated role in a stale token", async () => {
    // The token still says ADMIN, but the database has already changed this user to INSTRUCTOR.
    setAuthenticatedUser("instructor-user-a", "INSTRUCTOR");
    mocks.studentFindMany.mockResolvedValue([]);

    const response = await request(
      "/students",
      createToken("instructor-user-a", "ADMIN")
    );

    expect(response.status).toBe(200);
    expect(mocks.studentFindMany).toHaveBeenCalledTimes(1);

    const query = mocks.studentFindMany.mock.calls[0][0];
    expect(query.where.OR[0].workouts.some.instructor.is.userId).toBe(
      "instructor-user-a"
    );
  });

  it("ignores a spoofed instructorId when an instructor creates a workout", async () => {
    setAuthenticatedUser("instructor-user-a", "INSTRUCTOR");
    mocks.instructorFindUnique.mockImplementation(async (args: {
      where: { userId?: string; id?: string; gymId?: string | null };
    }) => {
      if (args.where.userId === "instructor-user-a") {
        return { id: "instructor-a" };
      }
      if (args.where.id === "instructor-a") {
        return { id: "instructor-a", user: { active: true } };
      }
      return null;
    });
    mocks.studentFindFirst.mockResolvedValue({
      id: "student-a",
      active: true,
      user: { active: true },
    });
    mocks.workoutCreate.mockResolvedValue({
      id: "workout-created",
      instructorId: "instructor-a",
    });
    mocks.auditLogCreate.mockResolvedValue({ id: "audit-log-1" });
    mocks.transaction.mockImplementation(
      async (callback: (transaction: never) => Promise<unknown>) =>
        callback({
          workout: { create: mocks.workoutCreate },
          auditLog: { create: mocks.auditLogCreate },
        } as never)
    );

    const response = await request(
      "/workouts",
      createToken("instructor-user-a", "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: "student-a",
          instructorId: "instructor-b",
          name: "Treino criado com escopo seguro",
        }),
      }
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      success: true,
      data: { id: "workout-created", instructorId: "instructor-a" },
    });
    expect(mocks.studentFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "student-a",
          gymId: null,
          OR: expect.arrayContaining([
            {
              workouts: {
                some: { instructor: { is: { userId: "instructor-user-a", gymId: null } } },
              },
            },
          ]),
        }),
      })
    );
    expect(mocks.workoutCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        studentId: "student-a",
        instructorId: "instructor-a",
        name: "Treino criado com escopo seguro",
      }),
    });
    expect(mocks.workoutCreate).not.toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ instructorId: "instructor-b" }),
      })
    );
  });
});
