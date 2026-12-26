import { randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "../lib/prisma";
import {
  createPersistedIntegrationSession,
  getPersistedIntegrationSessionId,
} from "../utils/integration-session";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { workoutSessionRoutes } from "../routes/workout-session.routes";

const JWT_SECRET = "evocore-workout-session-integration-secret";
let server: Server;
let baseUrl = "";
let adminUserId = "";
let gymAId = "";
let gymBId = "";
let instructorUserId = "";
let instructorId = "";
let studentUserId = "";
let studentId = "";
let otherStudentUserId = "";
let otherStudentId = "";
const workoutIds: string[] = [];
const sessionIds: string[] = [];

function token(id: string, role: "ADMIN" | "INSTRUCTOR" | "STUDENT") {
  return jwt.sign({ id, role, sid: getPersistedIntegrationSessionId(id) }, JWT_SECRET, { algorithm: "HS256", expiresIn: "5m" });
}

async function createUser(role: "ADMIN" | "INSTRUCTOR" | "STUDENT") {
  return prisma.user.create({
    data: {
      name: `Workout integration ${role}`,
      email: `workout-${role.toLowerCase()}-${randomUUID()}@integration.evocore.test`,
      password: "not-a-real-password-hash",
      role,
      active: true,
    },
    select: { id: true },
  });
}

async function request(path: string, authToken?: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (authToken) headers.set("authorization", `Bearer ${authToken}`);
  return fetch(`${baseUrl}${path}`, { ...init, headers });
}

function json(method: string, body?: unknown): RequestInit {
  return {
    method,
    headers: { "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
}

const modalities = [
  { name: "CrossFit AMRAP", category: "CROSSFIT" as const, config: { format: "AMRAP", durationMinutes: 12, rounds: 5 }, result: { roundsCompleted: 5, repsCompleted: 7 } },
  { name: "CrossFit EMOM", category: "CROSSFIT" as const, config: { format: "EMOM", durationMinutes: 10 }, result: { roundsCompleted: 10, repsCompleted: 30 } },
  { name: "CrossFit For Time", category: "CROSSFIT" as const, config: { format: "FOR_TIME", durationMinutes: 20 }, result: { completionTimeSeconds: 845, roundsCompleted: 3, repsCompleted: 12 } },
  { name: "Functional Circuit", category: "FUNCTIONAL" as const, config: { format: "CIRCUIT", rounds: 3, workSeconds: 40, restSeconds: 20, stations: [{ name: "Air squat" }, { name: "Burpee" }] }, result: { stationResults: [{ stationOrder: 1, completed: true, durationSeconds: 40, repsCompleted: 20 }, { stationOrder: 2, completed: true, durationSeconds: 40, repsCompleted: 12 }] } },
  { name: "Hyrox Simulation", category: "HYROX" as const, config: { format: "HYROX", stations: [{ name: "Run", distanceMeters: 1000 }, { name: "Sled push", loadKg: 100 }] }, result: { stationResults: [{ stationOrder: 1, completed: true, durationSeconds: 300, distanceMeters: 1000 }, { stationOrder: 2, completed: true, durationSeconds: 120, loadKg: 100 }] } },
];

describe("PostgreSQL integration: scheduled workout sessions", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    const [admin, instructor, student, otherStudent] = await Promise.all([
      createUser("ADMIN"), createUser("INSTRUCTOR"), createUser("STUDENT"), createUser("STUDENT"),
    ]);
    adminUserId = admin.id;
    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Workout Integration Gym A ${randomUUID()}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Workout Integration Gym B ${randomUUID()}` }, select: { id: true } }),
    ]);
    gymAId = gymA.id;
    gymBId = gymB.id;
    await prisma.user.update({
      where: { id: adminUserId },
      data: { gyms: { connect: { id: gymAId } } },
    });
    instructorUserId = instructor.id;
    studentUserId = student.id;
    otherStudentUserId = otherStudent.id;

    await Promise.all(
      [adminUserId, instructorUserId, studentUserId, otherStudentUserId].map(
        createPersistedIntegrationSession
      )
    );

    const [instructorRecord, studentRecord, otherStudentRecord] = await Promise.all([
      prisma.instructor.create({ data: { userId: instructorUserId, specialty: "Conditioning", gymId: gymAId }, select: { id: true } }),
      prisma.student.create({ data: { userId: studentUserId, active: true, gymId: gymAId }, select: { id: true } }),
      prisma.student.create({ data: { userId: otherStudentUserId, active: true, gymId: gymBId }, select: { id: true } }),
    ]);
    instructorId = instructorRecord.id;
    studentId = studentRecord.id;
    otherStudentId = otherStudentRecord.id;

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/api", workoutSessionRoutes);
    app.use(errorMiddleware);
    server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, () => resolve(listening));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 30_000);


  afterAll(async () => {
    if (server) {
  try {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
  } catch (error) {
    console.error("Falha ao encerrar servidor de integração:", error);
  }
}

    const cleanupErrors: unknown[] = [];

    async function cleanup(operation: () => Promise<unknown>) {
      try {
        await operation();
      } catch (error) {
        cleanupErrors.push(error);
      }
    }

    try {
      if (sessionIds.length) {
        await cleanup(() =>
          prisma.workoutSession.deleteMany({
            where: { id: { in: sessionIds } },
          })
        );
      }

      if (workoutIds.length) {
        await cleanup(() =>
          prisma.workout.deleteMany({
            where: { id: { in: workoutIds } },
          })
        );
      }

      const studentIds = [studentId, otherStudentId].filter(Boolean);
      if (studentIds.length) {
        await cleanup(() =>
          prisma.student.deleteMany({
            where: { id: { in: studentIds } },
          })
        );
      }

      if (instructorId) {
        await cleanup(() =>
          prisma.instructor.deleteMany({
            where: { id: instructorId },
          })
        );
      }

      const userIds = [
        adminUserId,
        instructorUserId,
        studentUserId,
        otherStudentUserId,
      ].filter(Boolean);

      if (userIds.length) {
        await cleanup(() =>
          prisma.user.deleteMany({
            where: { id: { in: userIds } },
          })
        );
      }

      const gymIds = [gymAId, gymBId].filter(Boolean);
      if (gymIds.length) {
        await cleanup(() =>
          prisma.gym.deleteMany({
            where: { id: { in: gymIds } },
          })
        );
      }
    } finally {
      vi.unstubAllEnvs();
    }

    if (cleanupErrors.length) {
      throw new AggregateError(
        cleanupErrors,
        "Falha ao limpar registros do teste de workout sessions."
      );
    }
  }, 30_000);


  async function createWorkout(name: string, category: "STRENGTH" | "CROSSFIT" | "FUNCTIONAL" | "HYROX", modalityConfig: unknown = null) {
    const workout = await prisma.workout.create({
      data: {
        name, category, studentId, instructorId,
        split: "A",
        modalityConfig: modalityConfig as never,
        exercises: {
          create: [{
            exerciseName: `${name} movement`, sets: 2, repetitions: 10,
            restSeconds: 60, weight: 25, intensity: "Moderada",
            difficulty: "Intermediária", exerciseOrder: 1,
          }]
        },
      },
      include: { exercises: true },
    });
    workoutIds.push(workout.id);
    return workout;
  }

  async function schedule(workoutId: string, auth = token(instructorUserId, "INSTRUCTOR")) {
    const response = await request(`/api/workouts/${workoutId}/sessions`, auth, json("POST", {
      scheduledAt: "2027-01-15T12:00:00.000Z",
      notes: "Sessão de integração",
    }));
    expect(response.status).toBe(201);
    const body = await response.json();
    sessionIds.push(body.data.id);
    return body.data;
  }

  function exerciseResults(exerciseId: string, exerciseName: string) {
    return {
      exercises: [{
        exerciseId, exerciseName,
        sets: [
          { setNumber: 1, repsCompleted: 10, loadKg: 25, restSeconds: 60, rpe: 7, completed: true },
          { setNumber: 2, repsCompleted: 8, loadKg: 25, restSeconds: 60, rpe: 8, completed: true },
        ],
      }],
    };
  }

  it("preserves immutable prescription snapshots and completes strength sessions with student ownership", async () => {
    const workout = await createWorkout("Strength A", "STRENGTH");
    const session = await schedule(workout.id);
    expect(session.status).toBe("SCHEDULED");
    expect(session.prescriptionSnapshot).toMatchObject({
      category: "STRENGTH",
      exercises: [{ id: workout.exercises[0].id, sets: 2, repetitions: 10, intensity: "Moderada", difficulty: "Intermediária" }],
    });

    await prisma.exercise.update({ where: { id: workout.exercises[0].id }, data: { repetitions: 15, weight: 40 } });
    const persisted = await prisma.workoutSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(persisted.prescriptionSnapshot).toMatchObject({ exercises: [{ repetitions: 10, weight: "25" }] });

    const listed = await request(`/api/workouts/${workout.id}/sessions`, token(studentUserId, "STUDENT"));
    expect(listed.status).toBe(200);
    expect((await listed.json()).data).toHaveLength(1);

    const foreignStart = await request(`/api/workout-sessions/${session.id}/start`, token(otherStudentUserId, "STUDENT"), json("PATCH"));
    expect(foreignStart.status).toBe(404);

    const start = await request(`/api/workout-sessions/${session.id}/start`, token(studentUserId, "STUDENT"), json("PATCH"));
    expect(start.status).toBe(200);
    const complete = await request(`/api/workout-sessions/${session.id}/complete`, token(studentUserId, "STUDENT"), json("PATCH", {
      results: exerciseResults(workout.exercises[0].id, workout.exercises[0].exerciseName),
      notes: "Execução concluída",
    }));
    expect(complete.status).toBe(200);
    expect((await complete.json()).data.status).toBe("COMPLETED");

    const repeated = await request(`/api/workout-sessions/${session.id}/complete`, token(studentUserId, "STUDENT"), json("PATCH", {
      results: exerciseResults(workout.exercises[0].id, workout.exercises[0].exerciseName),
    }));
    expect(repeated.status).toBe(409);
  });

  it.each(modalities)("validates and persists modality results for $name", async ({ name, category, config, result }) => {
    const workout = await createWorkout(name, category, config);
    const session = await schedule(workout.id, token(adminUserId, "ADMIN"));
    expect(session.prescriptionSnapshot).toMatchObject({ category, modalityConfig: config });

    const start = await request(`/api/workout-sessions/${session.id}/start`, token(studentUserId, "STUDENT"), json("PATCH"));
    expect(start.status).toBe(200);

    const invalid = await request(`/api/workout-sessions/${session.id}/complete`, token(studentUserId, "STUDENT"), json("PATCH", {
      results: { ...exerciseResults(workout.exercises[0].id, workout.exercises[0].exerciseName), modalityResults: { invalid: true } },
    }));
    expect(invalid.status).toBe(400);

    const complete = await request(`/api/workout-sessions/${session.id}/complete`, token(studentUserId, "STUDENT"), json("PATCH", {
      results: { ...exerciseResults(workout.exercises[0].id, workout.exercises[0].exerciseName), modalityResults: result },
    }));
    expect(complete.status).toBe(200);
    const stored = await prisma.workoutSession.findUniqueOrThrow({ where: { id: session.id } });
    expect(stored.status).toBe("COMPLETED");
    expect(stored.results).toMatchObject({ modalityResults: result });
  });

  it("isolates workout sessions between students from different gyms", async () => {
    const workout = await createWorkout("Cross-gym session boundary", "STRENGTH");
    const session = await schedule(workout.id);

    const foreignList = await request(
      `/api/workouts/${workout.id}/sessions`,
      token(otherStudentUserId, "STUDENT")
    );
    expect(foreignList.status).toBe(404);

    const foreignStart = await request(
      `/api/workout-sessions/${session.id}/start`,
      token(otherStudentUserId, "STUDENT"),
      json("PATCH")
    );
    expect(foreignStart.status).toBe(404);

    const foreignComplete = await request(
      `/api/workout-sessions/${session.id}/complete`,
      token(otherStudentUserId, "STUDENT"),
      json("PATCH", { results: {} })
    );
    expect(foreignComplete.status).toBe(404);

    const unchanged = await prisma.workoutSession.findUniqueOrThrow({
      where: { id: session.id },
      select: { status: true, startedAt: true, completedAt: true },
    });
    expect(unchanged).toEqual({
      status: "SCHEDULED",
      startedAt: null,
      completedAt: null,
    });
  });

  it("rejects scheduling by students and hides sessions from unrelated students", async () => {
    const workout = await createWorkout("Access boundary workout", "STRENGTH");
    const forbiddenSchedule = await request(`/api/workouts/${workout.id}/sessions`, token(studentUserId, "STUDENT"), json("POST", {
      scheduledAt: "2027-01-15T12:00:00.000Z",
    }));
    expect(forbiddenSchedule.status).toBe(403);

    const session = await schedule(workout.id);
    const hiddenList = await request(`/api/workouts/${workout.id}/sessions`, token(otherStudentUserId, "STUDENT"));
    expect(hiddenList.status).toBe(404);
    const hiddenComplete = await request(`/api/workout-sessions/${session.id}/complete`, token(otherStudentUserId, "STUDENT"), json("PATCH", { results: {} }));
    expect(hiddenComplete.status).toBe(404);
  });
});
