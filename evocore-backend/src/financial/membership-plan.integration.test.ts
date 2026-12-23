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
import { enrollmentRoutes } from "../routes/enrollment.routes";
import { createEnrollmentService } from "../services/enrollment/create.enrollment.service";
import { membershipPlanRoutes } from "../routes/membership-plan.routes";

const JWT_SECRET = "evocore-membership-plan-integration-secret";
let server: Server;
let baseUrl = "";
let adminId = "";
let studentIds: string[] = [];
let studentRecordIds: string[] = [];
let planId = "";
let enrollmentId = "";
let gymId = "";
const planName = `Plan management ${randomUUID()}`;

function token(id: string, role: "ADMIN" | "STUDENT") {
  return jwt.sign({ id, role, sid: getPersistedIntegrationSessionId(id) }, JWT_SECRET, { algorithm: "HS256", expiresIn: "5m" });
}

async function createStudent(index: number) {
  const user = await prisma.user.create({
    data: {
      name: `Plan Student ${index}`,
      email: `plan-student-${index}-${randomUUID()}@integration.evocore.test`,
      password: "not-a-real-password-hash",
      role: "STUDENT",
      active: true,
    },
    select: { id: true },
  });
  studentIds.push(user.id);
  const student = await prisma.student.create({
    data: { userId: user.id, active: true, gymId },
    select: { id: true },
  });
  studentRecordIds.push(student.id);
  return student.id;
}

async function request(path: string, authToken?: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (authToken) headers.set("authorization", `Bearer ${authToken}`);
  return fetch(`${baseUrl}${path}`, { ...init, headers });
}

function json(method: string, data: unknown): RequestInit {
  return { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) };
}

describe("PostgreSQL integration: membership plan management", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    const gym = await prisma.gym.create({ data: { name: `Membership integration gym ${randomUUID()}` }, select: { id: true } });
    gymId = gym.id;
    const admin = await prisma.user.create({
      data: {
        name: "Plan Management Admin",
        email: `plan-admin-${randomUUID()}@integration.evocore.test`,
        password: "not-a-real-password-hash",
        role: "ADMIN",
        active: true,
      },
      select: { id: true },
    });
    adminId = admin.id;
    await prisma.user.update({ where: { id: adminId }, data: { gyms: { connect: { id: gymId } } } });
    await createStudent(1);
    await createStudent(2);

    await Promise.all(
      [adminId, ...studentIds].map(createPersistedIntegrationSession)
    );

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/api/plans", membershipPlanRoutes);
    app.use("/api/enrollments", enrollmentRoutes);
    app.use(errorMiddleware);
    server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, () => resolve(listening));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  }, 30_000);

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
        server.closeAllConnections();
      });
    }
    try {
      if (studentRecordIds.length) {
        await prisma.payment.deleteMany({ where: { studentId: { in: studentRecordIds } } });
        await prisma.enrollment.deleteMany({ where: { studentId: { in: studentRecordIds } } });
        await prisma.student.deleteMany({ where: { id: { in: studentRecordIds } } });
      }
      if (planId) await prisma.membershipPlan.deleteMany({ where: { id: planId } });
      const ids = [adminId, ...studentIds].filter(Boolean);
      if (ids.length) await prisma.user.deleteMany({ where: { id: { in: ids } } });
      if (gymId) await prisma.gym.delete({ where: { id: gymId } });
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("updates catalog terms, toggles availability, and preserves existing enrollment and installment snapshots", async () => {
    const adminToken = token(adminId, "ADMIN");
    const createPlan = await request("/api/plans", adminToken, json("POST", {
      name: planName,
      price: 79.9,
      durationMonths: 2,
    }));
    expect(createPlan.status).toBe(201);
    planId = (await createPlan.json()).data.id;

    const firstEnrollmentResponse = await request("/api/enrollments", adminToken, json("POST", {
      studentId: studentRecordIds[0],
      planId,
    }));
    expect(firstEnrollmentResponse.status).toBe(201);
    const firstEnrollment = (await firstEnrollmentResponse.json()).data;
    enrollmentId = firstEnrollment.id;

    const originalPayments = await prisma.payment.findMany({
      where: { enrollmentId },
      orderBy: { installmentNumber: "asc" },
      select: { id: true, amount: true, dueDate: true, installmentNumber: true, status: true },
    });
    expect(originalPayments).toHaveLength(2);
    expect(originalPayments.every((payment) => Number(payment.amount) === 79.9)).toBe(true);

    const updateResponse = await request(`/api/plans/${planId}`, adminToken, json("PATCH", {
      name: `${planName} atualizado`,
      price: 149.5,
      durationMonths: 4,
    }));
    expect(updateResponse.status).toBe(200);
    expect((await updateResponse.json()).data).toMatchObject({
      name: `${planName} atualizado`,
      durationMonths: 4,
      active: true,
    });
    expect(Number((await prisma.membershipPlan.findUniqueOrThrow({ where: { id: planId } })).price)).toBe(149.5);

    const storedEnrollment = await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
    expect(Number(storedEnrollment.billingAmount)).toBe(79.9);
    expect(storedEnrollment.billingInstallments).toBe(2);
    const paymentsAfterUpdate = await prisma.payment.findMany({
      where: { enrollmentId },
      orderBy: { installmentNumber: "asc" },
      select: { id: true, amount: true, dueDate: true, installmentNumber: true, status: true },
    });
    expect(paymentsAfterUpdate).toEqual(originalPayments);

    const disableResponse = await request(`/api/plans/${planId}/status`, adminToken, json("PATCH", { active: false }));
    expect(disableResponse.status).toBe(200);
    expect((await disableResponse.json()).data.active).toBe(false);

    const blockedEnrollment = await request("/api/enrollments", adminToken, json("POST", {
      studentId: studentRecordIds[1],
      planId,
    }));
    expect(blockedEnrollment.status).toBe(404);

    const activateResponse = await request(`/api/plans/${planId}/status`, adminToken, json("PATCH", { active: true }));
    expect(activateResponse.status).toBe(200);
    expect((await activateResponse.json()).data.active).toBe(true);

    const nextEnrollmentResponse = await request("/api/enrollments", adminToken, json("POST", {
      studentId: studentRecordIds[1],
      planId,
    }));
    expect(nextEnrollmentResponse.status).toBe(201);
    const nextEnrollment = (await nextEnrollmentResponse.json()).data;
    expect(Number(nextEnrollment.billingAmount)).toBe(149.5);
    expect(nextEnrollment.billingInstallments).toBe(4);
    const nextPayments = await prisma.payment.findMany({ where: { enrollmentId: nextEnrollment.id } });
    expect(nextPayments).toHaveLength(4);
    expect(nextPayments.every((payment) => Number(payment.amount) === 149.5)).toBe(true);
  });


  it("rejects enrollment when the student or membership plan belongs to another gym", async () => {
    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Enrollment gym A ${randomUUID()}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Enrollment gym B ${randomUUID()}` }, select: { id: true } }),
    ]);
    const planA = await prisma.membershipPlan.create({
      data: { name: `Gym A plan ${randomUUID()}`, price: 50, durationMonths: 1, gymId: gymA.id },
      select: { id: true },
    });
    const planB = await prisma.membershipPlan.create({
      data: { name: `Gym B plan ${randomUUID()}`, price: 60, durationMonths: 1, gymId: gymB.id },
      select: { id: true },
    });
    const gymAUser = await prisma.user.create({
      data: {
        name: "Cross-gym enrollment fixture",
        email: `cross-gym-enrollment-${randomUUID()}@integration.evocore.test`,
        password: "not-a-real-password-hash",
        role: "STUDENT",
        active: true,
      },
      select: { id: true },
    });
    const gymAStudent = await prisma.student.create({
      data: { userId: gymAUser.id, active: true, gymId: gymA.id },
      select: { id: true },
    });

    try {
      await expect(
        createEnrollmentService({ studentId: studentRecordIds[1], planId: planA.id }, gymA.id)
      ).rejects.toThrow("Aluno não encontrado ou inativo.");

      await expect(
        createEnrollmentService({ studentId: gymAStudent.id, planId: planB.id }, gymA.id)
      ).rejects.toThrow("Plano não encontrado ou inativo.");

      expect(await prisma.enrollment.count({
        where: { studentId: { in: studentRecordIds }, gymId: gymA.id },
      })).toBe(0);
    } finally {
      await prisma.student.deleteMany({ where: { id: gymAStudent.id } });
      await prisma.user.deleteMany({ where: { id: gymAUser.id } });
      await prisma.membershipPlan.deleteMany({ where: { id: { in: [planA.id, planB.id] } } });
      await prisma.gym.deleteMany({ where: { id: { in: [gymA.id, gymB.id] } } });
    }
  });

  it("rejects unauthorized access, empty updates, invalid values and duplicate names", async () => {
    const studentToken = token(studentIds[0], "STUDENT");
    const forbidden = await request(`/api/plans/${planId}`, studentToken, json("PATCH", { name: "Not allowed" }));
    expect(forbidden.status).toBe(403);

    const empty = await request(`/api/plans/${planId}`, token(adminId, "ADMIN"), json("PATCH", {}));
    expect(empty.status).toBe(400);

    const invalid = await request(`/api/plans/${planId}`, token(adminId, "ADMIN"), json("PATCH", { price: -10 }));
    expect(invalid.status).toBe(400);

    const duplicate = await request(`/api/plans/${planId}`, token(adminId, "ADMIN"), json("PATCH", { name: "Existing duplicate name" }));
    expect(duplicate.status).toBe(200);
    const secondPlan = await request("/api/plans", token(adminId, "ADMIN"), json("POST", {
      name: "Unique duplicate target",
      price: 10,
      durationMonths: 1,
    }));
    expect(secondPlan.status).toBe(201);
    const secondPlanId = (await secondPlan.json()).data.id;
    const collision = await request(`/api/plans/${planId}`, token(adminId, "ADMIN"), json("PATCH", {
      name: "Unique duplicate target",
    }));
    expect(collision.status).toBe(409);
    await prisma.membershipPlan.delete({ where: { id: secondPlanId } });
  });
});
