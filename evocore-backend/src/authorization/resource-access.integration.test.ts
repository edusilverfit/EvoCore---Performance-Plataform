import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { prisma } from "../lib/prisma";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { studentRoutes } from "../routes/student.routes";
import { workoutRoutes } from "../routes/workout.routes";

const JWT_SECRET = "evocore-postgres-integration-test-secret";

let server: Server;
let baseUrl: string;

let instructorAUserId = "";
let instructorBUserId = "";
let instructorAId = "";
let instructorBId = "";
let studentAId = "";
let studentBId = "";
let studentAUserId = "";
let studentBUserId = "";
let workoutAId = "";
let workoutBId = "";

function createToken(userId: string, role: string) {
  return jwt.sign({ id: userId, role }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
}

async function apiRequest(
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

async function createUser(name: string, role: "ADMIN" | "INSTRUCTOR" | "STUDENT") {
  const user = await prisma.user.create({
    data: {
      name,
      email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${randomUUID()}@integration.evocore.test`,
      password: "not-a-real-password-hash",
      role,
      active: true,
    },
    select: { id: true },
  });

  return user.id;
}

describe.sequential("PostgreSQL integration: instructor access boundaries", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    instructorAUserId = await createUser("Instructor A", "INSTRUCTOR");
    instructorBUserId = await createUser("Instructor B", "INSTRUCTOR");
    studentAUserId = await createUser("Student A", "STUDENT");
    studentBUserId = await createUser("Student B", "STUDENT");

    const [instructorA, instructorB, studentA, studentB] = await Promise.all([
      prisma.instructor.create({
        data: { userId: instructorAUserId, specialty: "Strength" },
        select: { id: true },
      }),
      prisma.instructor.create({
        data: { userId: instructorBUserId, specialty: "Conditioning" },
        select: { id: true },
      }),
      prisma.student.create({
        data: { userId: studentAUserId, active: true },
        select: { id: true },
      }),
      prisma.student.create({
        data: { userId: studentBUserId, active: true },
        select: { id: true },
      }),
    ]);

    instructorAId = instructorA.id;
    instructorBId = instructorB.id;
    studentAId = studentA.id;
    studentBId = studentB.id;

    const [workoutA, workoutB] = await Promise.all([
      prisma.workout.create({
        data: {
          name: "Workout owned by Instructor A",
          studentId: studentAId,
          instructorId: instructorAId,
          category: "STRENGTH",
        },
        select: { id: true },
      }),
      prisma.workout.create({
        data: {
          name: "Workout owned by Instructor B",
          studentId: studentBId,
          instructorId: instructorBId,
          category: "RUNNING",
        },
        select: { id: true },
      }),
    ]);

    workoutAId = workoutA.id;
    workoutBId = workoutB.id;

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/students", studentRoutes);
    app.use("/workouts", workoutRoutes);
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

    const userIds = [
      instructorAUserId,
      instructorBUserId,
      studentAUserId,
      studentBUserId,
    ].filter(Boolean);

    try {
      if (userIds.length) {
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: userIds } },
        });
      }

      const instructorIds = [instructorAId, instructorBId].filter(Boolean);
      const workoutIds = [workoutAId, workoutBId].filter(Boolean);

      // Remove every workout owned by the temporary instructors, including a
      // workout left behind if an assertion fails halfway through a test.
      if (instructorIds.length) {
        await prisma.workout.deleteMany({
          where: { instructorId: { in: instructorIds } },
        });
      }
      if (workoutIds.length) {
        await prisma.workout.deleteMany({
          where: { id: { in: workoutIds } },
        });
      }

      const studentIds = [studentAId, studentBId].filter(Boolean);
      if (studentIds.length) {
        await prisma.student.deleteMany({
          where: { id: { in: studentIds } },
        });
      }

      if (instructorIds.length) {
        await prisma.instructor.deleteMany({
          where: { id: { in: instructorIds } },
        });
      }

      if (userIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("rejects unauthenticated requests before querying protected resources", async () => {
    const response = await apiRequest("/workouts");

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
    });
  });

  it("returns only the authenticated instructor's workouts", async () => {
    const response = await apiRequest(
      "/workouts",
      createToken(instructorAUserId, "INSTRUCTOR")
    );

    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.success).toBe(true);
    expect(body.data.map((workout: { id: string }) => workout.id)).toEqual([
      workoutAId,
    ]);
    expect(body.data.map((workout: { id: string }) => workout.id)).not.toContain(
      workoutBId
    );
  });

  it("hides another instructor's workout with the same 404 response used for missing resources", async () => {
    const response = await apiRequest(
      `/workouts/${workoutAId}`,
      createToken(instructorBUserId, "INSTRUCTOR")
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "RESOURCE_NOT_FOUND",
      message: "Recurso não encontrado.",
    });
  });

  it("returns only students related to the authenticated instructor", async () => {
    const response = await apiRequest(
      "/students",
      createToken(instructorAUserId, "INSTRUCTOR")
    );

    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.success).toBe(true);
    expect(body.data.map((student: { id: string }) => student.id)).toEqual([
      studentAId,
    ]);
    expect(body.data.map((student: { id: string }) => student.id)).not.toContain(
      studentBId
    );
  });

  it("uses the current database role instead of trusting an elevated role in a stale JWT", async () => {
    const staleAdminToken = createToken(instructorAUserId, "ADMIN");
    const response = await apiRequest("/students", staleAdminToken);

    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.data.map((student: { id: string }) => student.id)).toEqual([
      studentAId,
    ]);
    expect(body.data.map((student: { id: string }) => student.id)).not.toContain(
      studentBId
    );
  });

  it("derives the created workout instructor from the authenticated identity, ignoring a spoofed instructorId", async () => {
    const response = await apiRequest(
      "/workouts",
      createToken(instructorAUserId, "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: studentAId,
          instructorId: instructorBId,
          name: "Securely assigned workout",
        }),
      }
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);

    const createdWorkout = await prisma.workout.findUnique({
      where: { id: body.data.id },
      select: { id: true, instructorId: true, studentId: true },
    });

    expect(createdWorkout).toEqual({
      id: body.data.id,
      instructorId: instructorAId,
      studentId: studentAId,
    });

    await prisma.auditLog.deleteMany({
      where: { entityId: body.data.id, actorId: instructorAUserId },
    });
    await prisma.workout.delete({ where: { id: body.data.id } });
  });
});
