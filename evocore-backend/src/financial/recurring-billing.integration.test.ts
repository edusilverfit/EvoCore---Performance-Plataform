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
import {
  generateRecurringPaymentsForEnrollmentService,
} from "../services/payment/recurring-payment.service";
import {
  addMonthsPreservingMonthEnd,
} from "../services/payment/recurring-billing.utils";

const JWT_SECRET = "evocore-recurring-billing-integration-secret";

let server: Server;
let baseUrl: string;
let adminUserId = "";
let studentUserId = "";
let studentId = "";
let planId = "";
let enrollmentId = "";
let gymId = "";

const planName = `Recurring billing plan ${randomUUID()}`;

function createToken(userId: string, role: "ADMIN" | "STUDENT") {
  return jwt.sign({ id: userId, role, sid: getPersistedIntegrationSessionId(userId) }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
}

async function createUser(name: string, role: "ADMIN" | "STUDENT") {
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

describe("PostgreSQL integration: recurring enrollment billing", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const gym = await prisma.gym.create({ data: { name: `Recurring billing gym ${randomUUID()}` }, select: { id: true } });
    gymId = gym.id;
    adminUserId = await createUser("Recurring Billing Admin", "ADMIN");
    studentUserId = await createUser("Recurring Billing Student", "STUDENT");

    await Promise.all(
      [adminUserId, studentUserId].map(createPersistedIntegrationSession)
    );

    const student = await prisma.student.create({
      data: { userId: studentUserId, active: true },
      select: { id: true },
    });
    studentId = student.id;
    await prisma.user.update({ where: { id: adminUserId }, data: { gyms: { connect: { id: gymId } } } });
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

      if (planId) {
        await prisma.membershipPlan.deleteMany({ where: { id: planId } });
      }

      const userIds = [adminUserId, studentUserId].filter(Boolean);
      if (userIds.length) {
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: userIds } },
        });
      }

      if (studentId) {
        await prisma.student.deleteMany({ where: { id: studentId } });
      }

      if (userIds.length) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      if (gymId) await prisma.gym.delete({ where: { id: gymId } });
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("creates all numbered installments atomically with the enrollment price snapshot", async () => {
    const adminToken = createToken(adminUserId, "ADMIN");

    const planResponse = await apiRequest(
      "/api/plans",
      adminToken,
      jsonBody({
        name: planName,
        price: 59.9,
        durationMonths: 3,
      })
    );
    expect(planResponse.status).toBe(201);
    const plan = await planResponse.json();
    planId = plan.data.id;

    // Two simultaneous enrollment requests must serialize on the student lock:
    // exactly one succeeds and the other observes the active enrollment.
    const enrollmentResponses = await Promise.all([
      apiRequest(
        "/api/enrollments",
        adminToken,
        jsonBody({ studentId, planId })
      ),
      apiRequest(
        "/api/enrollments",
        adminToken,
        jsonBody({ studentId, planId })
      ),
    ]);

    expect(enrollmentResponses.map((response) => response.status).sort()).toEqual([
      201,
      409,
    ]);

    const enrollmentResponse = enrollmentResponses.find(
      (response) => response.status === 201
    );
    expect(enrollmentResponse).toBeDefined();

    const enrollment = (await enrollmentResponse!.json()).data;
    enrollmentId = enrollment.id;

    expect(enrollment.status).toBe("ACTIVE");
    expect(Number(enrollment.billingAmount)).toBe(59.9);
    expect(enrollment.billingInstallments).toBe(3);

    const installments = await prisma.payment.findMany({
      where: { enrollmentId },
      orderBy: { installmentNumber: "asc" },
    });

    expect(installments).toHaveLength(3);
    expect(installments.map((payment) => payment.installmentNumber)).toEqual([
      1,
      2,
      3,
    ]);
    expect(installments.every((payment) => payment.status === "PENDING")).toBe(
      true
    );
    expect(installments.every((payment) => Number(payment.amount) === 59.9)).toBe(
      true
    );

    const startDate = new Date(enrollment.startDate);
    installments.forEach((payment, index) => {
      expect(payment.dueDate.toISOString()).toBe(
        addMonthsPreservingMonthEnd(startDate, index).toISOString()
      );
    });
  });

  it("keeps an installment payable throughout its due calendar day", async () => {
    const response = await apiRequest(
      "/api/payments/overdue",
      createToken(adminUserId, "ADMIN")
    );

    expect(response.status).toBe(200);

    const firstInstallment = await prisma.payment.findUniqueOrThrow({
      where: {
        enrollmentId_installmentNumber: {
          enrollmentId,
          installmentNumber: 1,
        },
      },
      select: { status: true, dueDate: true },
    });

    expect(firstInstallment.dueDate.toISOString().slice(0, 10)).toBe(
      new Date().toISOString().slice(0, 10)
    );
    expect(firstInstallment.status).toBe("PENDING");
  });

  it("repairs missing installments concurrently without duplicates or repricing", async () => {
    await prisma.payment.delete({
      where: {
        enrollmentId_installmentNumber: {
          enrollmentId,
          installmentNumber: 2,
        },
      },
    });

    await prisma.membershipPlan.update({
      where: { id: planId },
      data: { price: 999.99, durationMonths: 5 },
    });

    const results = await Promise.all([
      generateRecurringPaymentsForEnrollmentService(enrollmentId),
      generateRecurringPaymentsForEnrollmentService(enrollmentId),
    ]);

    expect(results.reduce((sum, result) => sum + result.createdCount, 0)).toBe(1);

    const installments = await prisma.payment.findMany({
      where: { enrollmentId },
      orderBy: { installmentNumber: "asc" },
    });

    expect(installments).toHaveLength(3);
    expect(installments.map((payment) => payment.installmentNumber)).toEqual([
      1,
      2,
      3,
    ]);
    expect(Number(installments[1].amount)).toBe(59.9);

    const repeatedRun =
      await generateRecurringPaymentsForEnrollmentService(enrollmentId);
    expect(repeatedRun.createdCount).toBe(0);
  });

  it("cancels pending future installments, preserves settled charges, and never recreates cancelled installments", async () => {
    const adminToken = createToken(adminUserId, "ADMIN");
    const firstInstallment = await prisma.payment.findUniqueOrThrow({
      where: {
        enrollmentId_installmentNumber: {
          enrollmentId,
          installmentNumber: 1,
        },
      },
    });

    const payResponse = await apiRequest(
      `/api/payments/${firstInstallment.id}/pay`,
      adminToken,
      { method: "PATCH" }
    );
    expect(payResponse.status).toBe(200);
    expect((await payResponse.json()).data.status).toBe("PAID");

    // Race a reconciliation against cancellation after removing a future
    // installment. Row locking must leave no pending invoice behind.
    await prisma.payment.delete({
      where: {
        enrollmentId_installmentNumber: {
          enrollmentId,
          installmentNumber: 3,
        },
      },
    });

    const [cancelResponse, concurrentReconciliation] = await Promise.all([
      apiRequest(
        `/api/enrollments/${enrollmentId}/cancel`,
        adminToken,
        { method: "PATCH" }
      ),
      generateRecurringPaymentsForEnrollmentService(enrollmentId),
    ]);
    expect(cancelResponse.status).toBe(200);
    expect((await cancelResponse.json()).data.status).toBe("CANCELLED");
    expect(concurrentReconciliation.createdCount).toBeLessThanOrEqual(1);

    const reconciliation =
      await generateRecurringPaymentsForEnrollmentService(enrollmentId);
    expect(reconciliation.createdCount).toBe(0);

    const installments = await prisma.payment.findMany({
      where: { enrollmentId },
      orderBy: { installmentNumber: "asc" },
    });

    expect(installments[0].status).toBe("PAID");
    expect(installments.slice(1).every((payment) => payment.status === "CANCELLED")).toBe(
      true
    );
    expect(installments.some((payment) => payment.status === "PENDING")).toBe(false);

    const dashboardResponse = await apiRequest(
      "/api/dashboard/financial",
      adminToken
    );
    expect(dashboardResponse.status).toBe(200);
    const dashboard = (await dashboardResponse.json()).data;
    expect(dashboard.totalRevenue).toBeCloseTo(59.9, 2);
    expect(dashboard.receivedRevenue).toBeCloseTo(59.9, 2);
    expect(dashboard.pendingRevenue).toBe(0);
  });
});
