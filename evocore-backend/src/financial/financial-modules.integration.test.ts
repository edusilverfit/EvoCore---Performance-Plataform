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
import { dashboardRoutes } from "../routes/dashboard.routes";
import { enrollmentRoutes } from "../routes/enrollment.routes";
import { membershipPlanRoutes } from "../routes/membership-plan.routes";
import { paymentRoutes } from "../routes/payment.routes";

const JWT_SECRET = "evocore-financial-integration-test-secret";

let server: Server;
let baseUrl: string;

let adminUserId = "";
let instructorUserId = "";
let studentUserId = "";
let studentId = "";
let membershipPlanId = "";
let enrollmentId = "";
let paidPaymentId = "";
let overduePaymentId = "";
let cancelledPaymentId = "";
let gymId = "";

const planName = `Financial integration plan ${randomUUID()}`;

function createToken(userId: string, role: "ADMIN" | "INSTRUCTOR" | "STUDENT") {
  return jwt.sign({ id: userId, role, sid: getPersistedIntegrationSessionId(userId) }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "5m",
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

async function apiRequest(path: string, token?: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);

  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });
}

function jsonBody(data: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(data),
  };
}

describe("PostgreSQL integration: financial modules", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const gym = await prisma.gym.create({ data: { name: `Financial integration gym ${randomUUID()}` }, select: { id: true } });
    gymId = gym.id;
    adminUserId = await createUser("Financial Admin", "ADMIN");
    instructorUserId = await createUser("Financial Instructor", "INSTRUCTOR");
    studentUserId = await createUser("Financial Student", "STUDENT");

    await Promise.all(
      [adminUserId, instructorUserId, studentUserId].map(createPersistedIntegrationSession)
    );

    const student = await prisma.student.create({
      data: { userId: studentUserId, active: true },
      select: { id: true },
    });
    studentId = student.id;
    await prisma.user.update({ where: { id: adminUserId }, data: { gyms: { connect: { id: gymId } } } });
    await prisma.instructor.create({ data: { userId: instructorUserId, gymId } });
    await prisma.student.update({ where: { id: studentId }, data: { gymId } });

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/api/plans", membershipPlanRoutes);
    app.use("/api/enrollments", enrollmentRoutes);
    app.use("/api/payments", paymentRoutes);
    app.use("/api/dashboard", dashboardRoutes);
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
      if (studentId) {
        await prisma.payment.deleteMany({ where: { studentId } });
        await prisma.enrollment.deleteMany({ where: { studentId } });
      }

      if (membershipPlanId) {
        await prisma.membershipPlan.deleteMany({
          where: { id: membershipPlanId },
        });
      }

      const userIds = [adminUserId, instructorUserId, studentUserId].filter(Boolean);
      if (userIds.length) {
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: userIds } },
        });
      }

      if (studentId) {
        await prisma.student.deleteMany({ where: { id: studentId } });
      }

      if (userIds.length) {
        await prisma.instructor.deleteMany({ where: { userId: { in: userIds } } });
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      if (gymId) await prisma.gym.delete({ where: { id: gymId } });
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("requires administrator privileges for financial endpoints", async () => {
    const missingToken = await apiRequest("/api/plans");
    const instructorPlans = await apiRequest(
      "/api/plans",
      createToken(instructorUserId, "INSTRUCTOR")
    );
    const instructorDashboard = await apiRequest(
      "/api/dashboard/financial",
      createToken(instructorUserId, "INSTRUCTOR")
    );

    expect(missingToken.status).toBe(401);
    expect(await missingToken.json()).toMatchObject({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
    });

    expect(instructorPlans.status).toBe(403);
    expect(await instructorPlans.json()).toMatchObject({
      success: false,
      code: "ACCESS_DENIED",
    });

    expect(instructorDashboard.status).toBe(403);
    expect(await instructorDashboard.json()).toMatchObject({
      success: false,
      code: "ACCESS_DENIED",
    });
  });

  it("creates and lists membership plans and rejects duplicate names", async () => {
    const createResponse = await apiRequest(
      "/api/plans",
      createToken(adminUserId, "ADMIN"),
      jsonBody({
        name: planName,
        price: 129.9,
        durationMonths: 2,
      })
    );

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.success).toBe(true);
    expect(created.data).toMatchObject({
      name: planName,
      durationMonths: 2,
      active: true,
    });
    expect(Number(created.data.price)).toBe(129.9);
    membershipPlanId = created.data.id;

    const duplicateResponse = await apiRequest(
      "/api/plans",
      createToken(adminUserId, "ADMIN"),
      jsonBody({
        name: planName,
        price: 199,
        durationMonths: 3,
      })
    );
    expect(duplicateResponse.status).toBe(409);

    const listResponse = await apiRequest(
      "/api/plans",
      createToken(adminUserId, "ADMIN")
    );
    expect(listResponse.status).toBe(200);
    const listed = await listResponse.json();
    expect(listed.success).toBe(true);
    expect(listed.data.some((plan: { id: string }) => plan.id === membershipPlanId)).toBe(
      true
    );
  });

  it("creates, lists, cancels and renews a student enrollment", async () => {
    const createResponse = await apiRequest(
      "/api/enrollments",
      createToken(adminUserId, "ADMIN"),
      jsonBody({ studentId, planId: membershipPlanId })
    );

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.success).toBe(true);
    expect(created.data).toMatchObject({
      studentId,
      planId: membershipPlanId,
      status: "ACTIVE",
    });

    const expectedEndDate = new Date(created.data.startDate);
    expectedEndDate.setMonth(expectedEndDate.getMonth() + 2);
    expect(new Date(created.data.endDate).toISOString()).toBe(
      expectedEndDate.toISOString()
    );

    const duplicateResponse = await apiRequest(
      "/api/enrollments",
      createToken(adminUserId, "ADMIN"),
      jsonBody({ studentId, planId: membershipPlanId })
    );
    expect(duplicateResponse.status).toBe(409);

    const listResponse = await apiRequest(
      "/api/enrollments",
      createToken(adminUserId, "ADMIN")
    );
    expect(listResponse.status).toBe(200);
    expect(
      (await listResponse.json()).data.some(
        (enrollment: { id: string }) => enrollment.id === created.data.id
      )
    ).toBe(true);

    const cancelResponse = await apiRequest(
      `/api/enrollments/${created.data.id}/cancel`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );
    expect(cancelResponse.status).toBe(200);
    expect((await cancelResponse.json()).data.status).toBe("CANCELLED");

    const renewalResponse = await apiRequest(
      "/api/enrollments",
      createToken(adminUserId, "ADMIN"),
      jsonBody({ studentId, planId: membershipPlanId })
    );
    expect(renewalResponse.status).toBe(201);
    const renewal = await renewalResponse.json();
    enrollmentId = renewal.data.id;
    expect(renewal.data.status).toBe("ACTIVE");
  });

  it("creates pending payments, lists them and records payment with an audit trail", async () => {
    const createResponse = await apiRequest(
      "/api/payments",
      createToken(adminUserId, "ADMIN"),
      jsonBody({
        studentId,
        enrollmentId,
        amount: 150.5,
        dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      })
    );

    expect(createResponse.status).toBe(201);
    const created = await createResponse.json();
    expect(created.success).toBe(true);
    expect(created.data).toMatchObject({
      studentId,
      enrollmentId,
      status: "PENDING",
    });
    expect(Number(created.data.amount)).toBe(150.5);
    paidPaymentId = created.data.id;

    const pendingResponse = await apiRequest(
      "/api/payments/pending",
      createToken(adminUserId, "ADMIN")
    );
    expect(pendingResponse.status).toBe(200);
    expect(
      (await pendingResponse.json()).data.some(
        (payment: { id: string }) => payment.id === paidPaymentId
      )
    ).toBe(true);

    const payResponse = await apiRequest(
      `/api/payments/${paidPaymentId}/pay`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );
    expect(payResponse.status).toBe(200);
    const paid = await payResponse.json();
    expect(paid.data.status).toBe("PAID");
    expect(paid.data.paidAt).toBeTruthy();

    const auditLog = await prisma.auditLog.findFirst({
      where: {
        actorId: adminUserId,
        action: "PAYMENT_MARKED_PAID",
        entityId: paidPaymentId,
      },
    });
    expect(auditLog).not.toBeNull();
    expect(auditLog?.metadata).toMatchObject({
      previousStatus: "PENDING",
      newStatus: "PAID",
    });

    const duplicatePayResponse = await apiRequest(
      `/api/payments/${paidPaymentId}/pay`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );
    expect(duplicatePayResponse.status).toBe(409);
  });

  it("marks expired pending charges as overdue and supports charge cancellation", async () => {
    const overdueCreateResponse = await apiRequest(
      "/api/payments",
      createToken(adminUserId, "ADMIN"),
      jsonBody({
        studentId,
        amount: 80.25,
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
      })
    );
    expect(overdueCreateResponse.status).toBe(201);
    overduePaymentId = (await overdueCreateResponse.json()).data.id;

    const overdueResponse = await apiRequest(
      "/api/payments/overdue",
      createToken(adminUserId, "ADMIN")
    );
    expect(overdueResponse.status).toBe(200);
    expect(
      (await overdueResponse.json()).data.some(
        (payment: { id: string; status: string }) =>
          payment.id === overduePaymentId && payment.status === "OVERDUE"
      )
    ).toBe(true);

    const persistedOverdue = await prisma.payment.findUnique({
      where: { id: overduePaymentId },
      select: { status: true },
    });
    expect(persistedOverdue?.status).toBe("OVERDUE");

    const cancelCreateResponse = await apiRequest(
      "/api/payments",
      createToken(adminUserId, "ADMIN"),
      jsonBody({
        studentId,
        amount: 25.25,
        dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
      })
    );
    expect(cancelCreateResponse.status).toBe(201);
    cancelledPaymentId = (await cancelCreateResponse.json()).data.id;

    const cancelResponse = await apiRequest(
      `/api/payments/${cancelledPaymentId}/cancel`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );
    expect(cancelResponse.status).toBe(200);
    expect((await cancelResponse.json()).data.status).toBe("CANCELLED");
  });

  it("reconciles financial dashboard totals with persisted payment records", async () => {
    const ledger = await prisma.payment.findMany({
      where: {
        gymId,
      },
      select: {
        amount: true,
        status: true,
        paidAt: true,
        studentId: true,
      },
    });

    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const expected = ledger.reduce(
      (totals, payment) => {
        const amount = Number(payment.amount);
        if (
          payment.status !== "CANCELLED" &&
          payment.status !== "REFUNDED"
        ) {
          totals.totalRevenue += amount;
        }

        if (payment.status === "PAID") {
          totals.receivedRevenue += amount;
          if (payment.paidAt && payment.paidAt >= firstDayOfMonth) {
            totals.monthlyRevenue += amount;
          }
        }
        if (payment.status === "PENDING") totals.pendingRevenue += amount;
        if (payment.status === "OVERDUE") {
          totals.overdueRevenue += amount;
          totals.delinquentStudentIds.add(payment.studentId);
        }

        return totals;
      },
      {
        totalRevenue: 0,
        receivedRevenue: 0,
        pendingRevenue: 0,
        overdueRevenue: 0,
        monthlyRevenue: 0,
        delinquentStudentIds: new Set<string>(),
      }
    );

    const response = await apiRequest(
      "/api/dashboard/financial",
      createToken(adminUserId, "ADMIN")
    );

    expect(response.status).toBe(200);
    const dashboard = (await response.json()).data;
    expect(dashboard.totalRevenue).toBeCloseTo(expected.totalRevenue, 2);
    expect(dashboard.receivedRevenue).toBeCloseTo(expected.receivedRevenue, 2);
    expect(dashboard.pendingRevenue).toBeCloseTo(expected.pendingRevenue, 2);
    expect(dashboard.overdueRevenue).toBeCloseTo(expected.overdueRevenue, 2);
    expect(dashboard.monthlyRevenue).toBeCloseTo(expected.monthlyRevenue, 2);
    expect(dashboard.delinquentStudents).toBe(expected.delinquentStudentIds.size);
    expect(dashboard.monthlyRevenueHistory).toHaveLength(6);
  });
});
