import { createHash, randomUUID } from "node:crypto";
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
import { assessmentRoutes } from "../routes/assessment.routes";
import { attendanceRoutes } from "../routes/attendance.routes";
import { exerciseRoutes } from "../routes/exercise.routes";
import { measurementRoutes } from "../routes/measurement.routes";
import { notificationRoutes } from "../routes/notification.routes";
import { paymentRoutes } from "../routes/payment.routes";
import { dashboardRoutes } from "../routes/dashboard.routes";
import { membershipPlanRoutes } from "../routes/membership-plan.routes";
import { progressPhotoRoutes } from "../routes/progressPhoto.routes";
import { studentRoutes } from "../routes/student.routes";
import { workoutRoutes } from "../routes/workout.routes";

const JWT_SECRET = "evocore-postgres-integration-test-secret";

const mocks = vi.hoisted(() => ({
  uploadImage: vi.fn(),
}));

// Keep the PostgreSQL suite independent from Cloudinary credentials and
// assert that unauthorized uploads never reach the external storage adapter.
vi.mock("../services/UploadService", () => ({
  UploadService: class {
    uploadImage = mocks.uploadImage;
  },
}));


let server: Server;
let baseUrl: string;

let gymAId = "";
let gymBId = "";
let adminAUserId = "";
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
let exerciseAId = "";
let exerciseBId = "";
let assessmentAId = "";
let assessmentBId = "";
let portalForeignAssessmentId = "";
let createdAssessmentId = "";
let measurementAId = "";
let measurementBId = "";
let progressPhotoAId = "";
let progressPhotoBId = "";
let membershipPlanId = "";
let membershipPlanBId = "";
let financialPlanAId = "";
let financialPlanBId = "";
let financialPaymentAId = "";
let financialPaymentBId = "";

function createToken(userId: string, role: string) {
  return jwt.sign({ id: userId, role, sid: getPersistedIntegrationSessionId(userId) }, JWT_SECRET, {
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

describe("PostgreSQL integration: protected gym management modules", () => {
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);

    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Integration Gym A ${randomUUID()}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Integration Gym B ${randomUUID()}` }, select: { id: true } }),
    ]);
    gymAId = gymA.id;
    gymBId = gymB.id;

    adminAUserId = await createUser("Admin A", "ADMIN");
    await prisma.user.update({
      where: { id: adminAUserId },
      data: { gyms: { connect: { id: gymAId } } },
    });

    instructorAUserId = await createUser("Instructor A", "INSTRUCTOR");
    instructorBUserId = await createUser("Instructor B", "INSTRUCTOR");
    studentAUserId = await createUser("Student A", "STUDENT");
    studentBUserId = await createUser("Student B", "STUDENT");

    const [instructorA, instructorB, studentA, studentB] = await Promise.all([
      prisma.instructor.create({
        data: { userId: instructorAUserId, specialty: "Strength", gymId: gymAId },
        select: { id: true },
      }),
      prisma.instructor.create({
        data: { userId: instructorBUserId, specialty: "Conditioning", gymId: gymBId },
        select: { id: true },
      }),
      prisma.student.create({
        data: { userId: studentAUserId, active: true, gymId: gymAId },
        select: { id: true },
      }),
      prisma.student.create({
        data: {
          userId: studentBUserId,
          active: true,
          gymId: gymBId,
          qrCodeTokenHash: createHash("sha256").update("gym-b-private-qr-token").digest("hex"),
        },
        select: { id: true },
      }),
    ]);

    instructorAId = instructorA.id;
    instructorBId = instructorB.id;
    studentAId = studentA.id;
    studentBId = studentB.id;

    await Promise.all([
      adminAUserId,
      instructorAUserId,
      instructorBUserId,
      studentAUserId,
      studentBUserId,
    ].map(createPersistedIntegrationSession));

    const now = new Date();
    const [workoutA, workoutB, membershipPlan] = await Promise.all([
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
      prisma.membershipPlan.create({
        data: {
          name: `Integration plan ${randomUUID()}`,
          price: 99.9,
          durationMonths: 1,
          active: true,
          gymId: gymAId,
        },
        select: { id: true },
      }),
    ]);

    workoutAId = workoutA.id;
    workoutBId = workoutB.id;
    membershipPlanId = membershipPlan.id;
    const membershipPlanB = await prisma.membershipPlan.create({
      data: { name: `Integration plan B ${randomUUID()}`, price: 99.9, durationMonths: 1, active: true, gymId: gymBId },
      select: { id: true },
    });
    membershipPlanBId = membershipPlanB.id;

    const [exerciseA, exerciseB] = await Promise.all([
      prisma.exercise.create({
        data: {
          workoutId: workoutAId,
          exerciseName: "Integration squat A",
          sets: 3,
          repetitions: 10,
          restSeconds: 60,
          exerciseOrder: 1,
          weight: 30,
        },
        select: { id: true },
      }),
      prisma.exercise.create({
        data: {
          workoutId: workoutBId,
          exerciseName: "Integration run B",
          sets: 3,
          repetitions: 10,
          restSeconds: 60,
          exerciseOrder: 1,
        },
        select: { id: true },
      }),
    ]);

    exerciseAId = exerciseA.id;
    exerciseBId = exerciseB.id;

    const [assessmentA, assessmentB] = await Promise.all([
      prisma.physicalAssessment.create({
        data: {
          studentId: studentAId,
          instructorId: instructorAId,
          weight: 80,
          height: 1.8,
          bmi: 24.69,
          observations: "Integration fixture A",
        },
        select: { id: true },
      }),
      prisma.physicalAssessment.create({
        data: {
          studentId: studentBId,
          instructorId: instructorBId,
          weight: 70,
          height: 1.7,
          bmi: 24.22,
          observations: "Integration fixture B",
        },
        select: { id: true },
      }),
    ]);

    assessmentAId = assessmentA.id;
    assessmentBId = assessmentB.id;

    const [measurementA, measurementB, photoA, photoB] = await Promise.all([
      prisma.bodyMeasurement.create({
        data: {
          assessmentId: assessmentAId,
          chest: 100,
          waist: 80,
          abdomen: 85,
        },
        select: { id: true },
      }),
      prisma.bodyMeasurement.create({
        data: {
          assessmentId: assessmentBId,
          chest: 95,
          waist: 78,
          abdomen: 82,
        },
        select: { id: true },
      }),
      prisma.progressPhoto.create({
        data: {
          assessmentId: assessmentAId,
          frontPhotoUrl: "https://integration.evocore.test/student-a-front.jpg",
          notes: "Integration fixture A",
        },
        select: { id: true },
      }),
      prisma.progressPhoto.create({
        data: {
          assessmentId: assessmentBId,
          frontPhotoUrl: "https://integration.evocore.test/student-b-front.jpg",
          notes: "Integration fixture B",
        },
        select: { id: true },
      }),
    ]);

    measurementAId = measurementA.id;
    measurementBId = measurementB.id;
    progressPhotoAId = photoA.id;
    progressPhotoBId = photoB.id;

    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - 1);
    const endDate = new Date(now);
    endDate.setDate(endDate.getDate() + 30);

    await prisma.enrollment.createMany({
      data: [
        {
          studentId: studentAId,
          planId: membershipPlanId,
          startDate,
          endDate,
          status: "ACTIVE",
          gymId: gymAId,
          billingAmount: 99.9,
          billingInstallments: 1,
        },
        {
          studentId: studentBId,
          planId: membershipPlanBId,
          gymId: gymBId,
          startDate,
          endDate,
          status: "ACTIVE",
          billingAmount: 99.9,
          billingInstallments: 1,
        },
      ],
    });

    await Promise.all([
      prisma.payment.create({
        data: {
          studentId: studentAId,
          gymId: gymAId,
          amount: 99.9,
          dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
      }),
      prisma.payment.create({
        data: {
          studentId: studentBId,
          gymId: gymBId,
          amount: 99.9,
          dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
      }),
    ]);

    await prisma.assessmentAppointment.createMany({
      data: [
        {
          studentId: studentAId,
          instructorId: instructorAId,
          scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          studentId: studentBId,
          instructorId: instructorBId,
          scheduledAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
        },
      ],
    });

    const [financialPlanA, financialPlanB] = await Promise.all([
      prisma.membershipPlan.create({
        data: { name: `Financial A ${randomUUID()}`, price: 40, durationMonths: 1, gymId: gymAId },
        select: { id: true },
      }),
      prisma.membershipPlan.create({
        data: { name: `Financial B ${randomUUID()}`, price: 90, durationMonths: 1, gymId: gymBId },
        select: { id: true },
      }),
    ]);
    financialPlanAId = financialPlanA.id;
    financialPlanBId = financialPlanB.id;

    const [financialPaymentA, financialPaymentB] = await Promise.all([
      prisma.payment.create({
        data: {
          studentId: studentAId,
          gymId: gymAId,
          amount: 40,
          dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
      prisma.payment.create({
        data: {
          studentId: studentBId,
          gymId: gymBId,
          amount: 90,
          dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
    ]);
    financialPaymentAId = financialPaymentA.id;
    financialPaymentBId = financialPaymentB.id;

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/students", studentRoutes);
    app.use("/workouts", workoutRoutes);
    app.use("/assessments", assessmentRoutes);
    app.use("/attendance", attendanceRoutes);
    app.use("/exercises", exerciseRoutes);
    app.use("/measurements", measurementRoutes);
    app.use("/progress-photos", progressPhotoRoutes);
    app.use("/notifications", notificationRoutes);
    app.use("/payments", paymentRoutes);
    app.use("/dashboard", dashboardRoutes);
    app.use("/plans", membershipPlanRoutes);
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
      adminAUserId,
      instructorAUserId,
      instructorBUserId,
      studentAUserId,
      studentBUserId,
    ].filter(Boolean);
    const instructorIds = [instructorAId, instructorBId].filter(Boolean);
    const studentIds = [studentAId, studentBId].filter(Boolean);
    const workoutIds = [workoutAId, workoutBId].filter(Boolean);
    const assessmentIds = [
      assessmentAId,
      assessmentBId,
      portalForeignAssessmentId,
      createdAssessmentId,
    ].filter(Boolean);

    try {
      if (userIds.length) {
        await prisma.auditLog.deleteMany({
          where: { actorId: { in: userIds } },
        });
      }

      if (studentIds.length) {
        await prisma.assessmentAppointment.deleteMany({
          where: { studentId: { in: studentIds } },
        });
        await prisma.payment.deleteMany({
          where: { studentId: { in: studentIds } },
        });
        await prisma.notification.deleteMany({
          where: { userId: { in: userIds } },
        });
        await prisma.attendance.deleteMany({
          where: { studentId: { in: studentIds } },
        });
        await prisma.exercisePerformance.deleteMany({
          where: { studentId: { in: studentIds } },
        });
      }

      if (instructorIds.length) {
        // Include workouts created by HTTP requests during the tests, not only
        // the two initial fixtures, so teardown never leaves student FKs behind.
        await prisma.workout.deleteMany({
          where: { instructorId: { in: instructorIds } },
        });
      } else if (workoutIds.length) {
        await prisma.workout.deleteMany({
          where: { id: { in: workoutIds } },
        });
      }

      if (assessmentIds.length) {
        await prisma.bodyMeasurement.deleteMany({
          where: { assessmentId: { in: assessmentIds } },
        });
        await prisma.progressPhoto.deleteMany({
          where: { assessmentId: { in: assessmentIds } },
        });
        await prisma.physicalAssessment.deleteMany({
          where: { id: { in: assessmentIds } },
        });
      }

      if (studentIds.length) {
        await prisma.enrollment.deleteMany({
          where: { studentId: { in: studentIds } },
        });
        await prisma.student.deleteMany({
          where: { id: { in: studentIds } },
        });
      }

      if (instructorIds.length) {
        await prisma.instructor.deleteMany({
          where: { id: { in: instructorIds } },
        });
      }

      const planIds = [membershipPlanId, membershipPlanBId, financialPlanAId, financialPlanBId].filter(Boolean);
      if (planIds.length) {
        await prisma.membershipPlan.deleteMany({
          where: { id: { in: planIds } },
        });
      }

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

  it("enforces tenant membership and isolates real gym records across tenants", async () => {
    const adminToken = createToken(adminAUserId, "ADMIN");

    const ownStudents = await apiRequest("/students", adminToken);
    expect(ownStudents.status).toBe(200);
    expect((await ownStudents.json()).data.map((student: { id: string }) => student.id)).toContain(studentAId);
    expect((await apiRequest(`/students/${studentBId}`, adminToken)).status).toBe(404);

    const foreignGymHeader = await apiRequest("/students", adminToken, {
      headers: { "x-gym-id": gymBId },
    });
    expect(foreignGymHeader.status).toBe(403);
    expect(await foreignGymHeader.json()).toMatchObject({
      success: false,
      code: "GYM_ACCESS_DENIED",
    });

    const ownWorkout = await apiRequest(`/workouts/${workoutAId}`, adminToken);
    expect(ownWorkout.status).toBe(200);
    expect((await apiRequest(`/workouts/${workoutBId}`, adminToken)).status).toBe(404);

    const foreignAssessment = await apiRequest(`/assessments/${assessmentBId}`, adminToken);
    expect(foreignAssessment.status).toBe(404);

    const foreignMeasurement = await apiRequest(
      `/measurements/assessment/${assessmentBId}`,
      adminToken
    );
    expect(foreignMeasurement.status).toBe(404);

    const foreignPhoto = await apiRequest(
      `/progress-photos/assessment/${assessmentBId}`,
      adminToken
    );
    expect(foreignPhoto.status).toBe(404);
  });

  it("isolates payments, financial dashboards and membership plans by gym", async () => {
    const adminToken = createToken(adminAUserId, "ADMIN");

    const paymentsResponse = await apiRequest("/payments", adminToken);
    expect(paymentsResponse.status).toBe(200);
    const payments = (await paymentsResponse.json()).data as Array<{ id: string }>;
    expect(payments.some((payment) => payment.id === financialPaymentAId)).toBe(true);
    expect(payments.some((payment) => payment.id === financialPaymentBId)).toBe(false);

    const pendingResponse = await apiRequest("/payments/pending", adminToken);
    expect(pendingResponse.status).toBe(200);
    const pending = (await pendingResponse.json()).data as Array<{ id: string }>;
    expect(pending.some((payment) => payment.id === financialPaymentAId)).toBe(true);
    expect(pending.some((payment) => payment.id === financialPaymentBId)).toBe(false);

    expect((await apiRequest(`/payments/${financialPaymentBId}/pay`, adminToken, { method: "PATCH" })).status).toBe(404);
    expect((await apiRequest(`/payments/${financialPaymentBId}/cancel`, adminToken, { method: "PATCH" })).status).toBe(404);
    const foreignPaymentAfterAttempts = await prisma.payment.findUnique({
      where: { id: financialPaymentBId },
      select: { status: true },
    });
    expect(foreignPaymentAfterAttempts?.status).toBe("PENDING");

    const dashboardResponse = await apiRequest("/dashboard/financial", adminToken);
    expect(dashboardResponse.status).toBe(200);
    const dashboard = (await dashboardResponse.json()).data;
    expect(dashboard.pendingRevenue).toBeCloseTo(139.9, 2);
    expect(dashboard.recentPayments.some((payment: { id: string }) => payment.id === financialPaymentBId)).toBe(false);

    const plansResponse = await apiRequest("/plans", adminToken);
    expect(plansResponse.status).toBe(200);
    const plans = (await plansResponse.json()).data as Array<{ id: string }>;
    expect(plans.some((plan) => plan.id === financialPlanAId)).toBe(true);
    expect(plans.some((plan) => plan.id === financialPlanBId)).toBe(false);
  });

  it("scopes administrator notifications to the selected gym", async () => {
    const response = await apiRequest(
      "/notifications",
      createToken(adminAUserId, "ADMIN")
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    const notifications = body.data.notifications as Array<{
      message: string;
      link: string | null;
      type: string;
    }>;

    expect(notifications.length).toBeGreaterThan(0);
    expect(notifications.some((item) => item.message.includes("Student A"))).toBe(true);
    expect(notifications.some((item) => item.message.includes("Student B"))).toBe(false);
    expect(notifications.some((item) => item.link?.includes(studentBId))).toBe(false);
    expect(notifications.some((item) => item.type === "PAYMENT_DUE")).toBe(true);
    expect(notifications.some((item) => item.type === "ASSESSMENT_APPOINTMENT")).toBe(true);
  });

  it("prevents QR check-in from resolving a student in another gym", async () => {
    const response = await apiRequest(
      "/attendance/qr-check-in",
      createToken(adminAUserId, "ADMIN"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: "gym-b-private-qr-token" }),
      }
    );

    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "NOT_FOUND",
      message: "QR Code inválido ou não encontrado.",
    });

    expect(
      await prisma.attendance.count({ where: { studentId: studentBId } })
    ).toBe(0);
  });

  it("prevents an administrator from updating a student in another gym", async () => {
    const response = await apiRequest(
      `/students/${studentBId}`,
      createToken(adminAUserId, "ADMIN"),
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: "+5511999999999" }),
      }
    );

    expect(response.status).toBe(404);

    const unchangedStudent = await prisma.student.findUnique({
      where: { id: studentBId },
      select: { phone: true, gymId: true },
    });

    expect(unchangedStudent).toEqual({ phone: null, gymId: gymBId });
  });

  it("requires authentication before exposing protected resources", async () => {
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
  });

  it("creates physical assessments using the authenticated instructor, not a spoofed instructorId", async () => {
    const response = await apiRequest(
      "/assessments",
      createToken(instructorAUserId, "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          studentId: studentAId,
          instructorId: instructorBId,
          weight: 80,
          height: 1.8,
          observations: "Assessment created through the real HTTP route",
        }),
      }
    );

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.success).toBe(true);

    createdAssessmentId = body.data.id;
    const persisted = await prisma.physicalAssessment.findUnique({
      where: { id: createdAssessmentId },
      select: { studentId: true, instructorId: true, bmi: true },
    });

    expect(persisted?.studentId).toBe(studentAId);
    expect(persisted?.instructorId).toBe(instructorAId);
    expect(Number(persisted?.bmi)).toBe(24.69);
  });

  it("allows an instructor to read their own assessment and hides another instructor's assessment", async () => {
    const ownResponse = await apiRequest(
      `/assessments/${assessmentAId}`,
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    const foreignResponse = await apiRequest(
      `/assessments/${assessmentAId}`,
      createToken(instructorBUserId, "INSTRUCTOR")
    );

    expect(ownResponse.status).toBe(200);
    expect((await ownResponse.json()).data.id).toBe(assessmentAId);
    expect(foreignResponse.status).toBe(404);
    expect(await foreignResponse.json()).toMatchObject({
      success: false,
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("restricts body measurements by their parent assessment", async () => {
    const ownResponse = await apiRequest(
      `/measurements/assessment/${assessmentAId}`,
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    expect(ownResponse.status).toBe(200);
    expect((await ownResponse.json()).data.id).toBe(measurementAId);

    const foreignRead = await apiRequest(
      `/measurements/assessment/${assessmentAId}`,
      createToken(instructorBUserId, "INSTRUCTOR")
    );
    expect(foreignRead.status).toBe(404);

    const ownerUpdate = await apiRequest(
      `/measurements/${measurementAId}`,
      createToken(instructorAUserId, "INSTRUCTOR"),
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ waist: 77 }),
      }
    );
    expect(ownerUpdate.status).toBe(200);

    const foreignUpdate = await apiRequest(
      `/measurements/${measurementAId}`,
      createToken(instructorBUserId, "INSTRUCTOR"),
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ waist: 60 }),
      }
    );
    expect(foreignUpdate.status).toBe(404);

    const persisted = await prisma.bodyMeasurement.findUnique({
      where: { id: measurementAId },
      select: { waist: true },
    });
    expect(Number(persisted?.waist)).toBe(77);
  });

  it("restricts progress photos and checks authorization before accepting private uploads", async () => {
    const ownResponse = await apiRequest(
      `/progress-photos/assessment/${assessmentAId}`,
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    expect(ownResponse.status).toBe(200);
    expect((await ownResponse.json()).data.id).toBe(progressPhotoAId);

    const foreignUpdate = await apiRequest(
      `/progress-photos/${progressPhotoAId}`,
      createToken(instructorBUserId, "INSTRUCTOR"),
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notes: "Unauthorized overwrite" }),
      }
    );
    expect(foreignUpdate.status).toBe(404);

    const form = new FormData();
    form.set("assessmentId", assessmentBId);
    form.set("notes", "This upload must be rejected before storage");
    const foreignUpload = await apiRequest(
      "/progress-photos/upload",
      createToken(instructorAUserId, "INSTRUCTOR"),
      { method: "POST", body: form }
    );
    expect(foreignUpload.status).toBe(404);
    expect(mocks.uploadImage).not.toHaveBeenCalled();

    const persisted = await prisma.progressPhoto.findUnique({
      where: { id: progressPhotoAId },
      select: { notes: true },
    });
    expect(persisted?.notes).toBe("Integration fixture A");
  });

  it("checks students into attendance only within the instructor's roster and scopes attendance summaries", async () => {
    const checkIn = await apiRequest(
      "/attendance/check-in",
      createToken(instructorAUserId, "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId: studentAId }),
      }
    );
    expect(checkIn.status).toBe(201);

    const foreignCheckIn = await apiRequest(
      "/attendance/check-in",
      createToken(instructorBUserId, "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId: studentAId }),
      }
    );
    expect(foreignCheckIn.status).toBe(404);

    const duplicateCheckIn = await apiRequest(
      "/attendance/check-in",
      createToken(instructorAUserId, "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ studentId: studentAId }),
      }
    );
    expect(duplicateCheckIn.status).toBe(409);

    const today = await apiRequest(
      "/attendance/today",
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    expect(today.status).toBe(200);
    const todayBody = await today.json();
    expect(todayBody.data).toHaveLength(1);
    expect(todayBody.data[0].student.id).toBe(studentAId);

    const count = await apiRequest(
      "/attendance/today/count",
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    expect(count.status).toBe(200);
    expect((await count.json()).data.totalAttendances).toBe(1);

    const ownHistory = await apiRequest(
      `/attendance/student/${studentAId}`,
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    expect(ownHistory.status).toBe(200);
    expect((await ownHistory.json()).data).toHaveLength(1);

    const foreignHistory = await apiRequest(
      `/attendance/student/${studentAId}`,
      createToken(instructorBUserId, "INSTRUCTOR")
    );
    expect(foreignHistory.status).toBe(404);
  });

  it("records and reads exercise performance only for the owning instructor and derives studentId from the workout", async () => {
    const record = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(instructorAUserId, "INSTRUCTOR"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          setsCompleted: 4,
          repetitionsCompleted: 10,
          weight: 32.5,
          perceivedExertion: 8,
          notes: "Progress recorded in integration test",
          studentId: studentBId,
        }),
      }
    );

    expect(record.status).toBe(201);
    const recordBody = await record.json();
    const persisted = await prisma.exercisePerformance.findUnique({
      where: { id: recordBody.data.id },
      select: { studentId: true, exerciseId: true, weight: true },
    });
    expect(persisted?.studentId).toBe(studentAId);
    expect(persisted?.exerciseId).toBe(exerciseAId);
    expect(Number(persisted?.weight)).toBe(32.5);

    const ownHistory = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(instructorAUserId, "INSTRUCTOR")
    );
    expect(ownHistory.status).toBe(200);
    expect((await ownHistory.json()).data).toHaveLength(1);

    const foreignHistory = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(instructorBUserId, "INSTRUCTOR")
    );
    expect(foreignHistory.status).toBe(404);

    const studentRecord = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(studentAUserId, "STUDENT"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          setsCompleted: 3,
          repetitionsCompleted: 12,
          weight: 35,
          perceivedExertion: 7,
          notes: "Student self-service progress",
          studentId: studentBId,
        }),
      }
    );
    expect(studentRecord.status).toBe(201);
    const studentRecordBody = await studentRecord.json();
    const studentPersisted = await prisma.exercisePerformance.findUnique({
      where: { id: studentRecordBody.data.id },
      select: { studentId: true, exerciseId: true },
    });
    expect(studentPersisted).toEqual({ studentId: studentAId, exerciseId: exerciseAId });

    const studentOwnHistory = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(studentAUserId, "STUDENT")
    );
    expect(studentOwnHistory.status).toBe(200);
    expect((await studentOwnHistory.json()).data).toHaveLength(2);

    const studentForeignRecord = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(studentBUserId, "STUDENT"),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ setsCompleted: 2, repetitionsCompleted: 8 }),
      }
    );
    expect(studentForeignRecord.status).toBe(404);
    expect(await prisma.exercisePerformance.count({
      where: { exerciseId: exerciseAId, studentId: studentBId },
    })).toBe(0);

    const studentForeignHistory = await apiRequest(
      `/exercises/${exerciseAId}/performance`,
      createToken(studentBUserId, "STUDENT")
    );
    expect(studentForeignHistory.status).toBe(404);

    const studentOtherWorkout = await apiRequest(
      `/exercises/${exerciseBId}/performance`,
      createToken(studentAUserId, "STUDENT")
    );
    expect(studentOtherWorkout.status).toBe(404);
  });

  it("returns only tenant-consistent records and metrics in the authenticated student's portal", async () => {
    const startDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const endDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const ownEnrollment = await prisma.enrollment.create({
      data: {
        studentId: studentAId,
        planId: financialPlanAId,
        gymId: gymAId,
        startDate,
        endDate,
        status: "ACTIVE",
        billingAmount: 40,
        billingInstallments: 1,
      },
      select: { id: true },
    });

    const foreignEnrollment = await prisma.enrollment.create({
      data: {
        studentId: studentBId,
        planId: financialPlanBId,
        gymId: gymBId,
        startDate,
        endDate,
        status: "ACTIVE",
        billingAmount: 90,
        billingInstallments: 1,
      },
      select: { id: true },
    });

    const [ownPayment, foreignPayment] = await Promise.all([
      prisma.payment.create({
        data: {
          studentId: studentAId,
          enrollmentId: ownEnrollment.id,
          gymId: gymAId,
          amount: 40,
          dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
      prisma.payment.create({
        data: {
          studentId: studentBId,
          enrollmentId: foreignEnrollment.id,
          gymId: gymBId,
          amount: 90,
          dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
    ]);

    await prisma.attendance.create({
      data: { studentId: studentAId, gymId: gymAId },
    });

    const foreignWorkout = await prisma.workout.create({
      data: {
        name: "Foreign tenant workout attached to student B",
        studentId: studentBId,
        instructorId: instructorBId,
        category: "STRENGTH",
      },
      select: { id: true },
    });

    await prisma.exercisePerformance.create({
      data: {
        exerciseId: exerciseBId,
        studentId: studentBId,
        setsCompleted: 3,
        repetitionsCompleted: 8,
        weight: 20,
      },
    });

    const foreignAssessment = await prisma.physicalAssessment.create({
      data: {
        studentId: studentBId,
        instructorId: instructorBId,
        weight: 65,
        height: 1.65,
        bmi: 23.88,
        observations: "Foreign instructor assessment must not appear in portal",
      },
      select: { id: true },
    });
    portalForeignAssessmentId = foreignAssessment.id;

    const response = await apiRequest(
      "/students/me/portal",
      createToken(studentAUserId, "STUDENT")
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.success).toBe(true);

    expect(body.data.activeEnrollment.id).toBe(ownEnrollment.id);
    expect(body.data.activeEnrollment.id).not.toBe(foreignEnrollment.id);

    const paymentIds = body.data.payments.map((payment: { id: string }) => payment.id);
    expect(paymentIds).toContain(ownPayment.id);
    expect(paymentIds).not.toContain(foreignPayment.id);

    const workoutIds = body.data.workouts.map((workout: { id: string }) => workout.id);
    expect(workoutIds).toContain(workoutAId);
    expect(workoutIds).not.toContain(foreignWorkout.id);

    const assessmentIds = body.data.assessments.map((assessment: { id: string }) => assessment.id);
    expect(assessmentIds).toContain(assessmentAId);
    expect(assessmentIds).not.toContain(foreignAssessment.id);

    const ownAttendanceCount = await prisma.attendance.count({
      where: { studentId: studentAId },
    });
    const ownAssessmentCount = await prisma.physicalAssessment.count({
      where: {
        studentId: studentAId,
        instructor: { is: { gymId: gymAId } },
      },
    });
    const ownPaymentCount = await prisma.payment.count({
      where: { studentId: studentAId, gymId: gymAId },
    });

    expect(body.data.metrics.totalAttendances).toBe(ownAttendanceCount);
    expect(body.data.metrics.totalAssessments).toBe(ownAssessmentCount);
    expect(body.data.metrics.totalPayments).toBe(ownPaymentCount);
    expect(body.data.metrics.overduePayments).toBe(0);

    const performanceRecords = body.data.workouts
      .flatMap((workout: { exercises: Array<{ performances: Array<{ id: string }> }> }) =>
        workout.exercises.flatMap((exercise) => exercise.performances)
      );
    const ownPerformanceIds = await prisma.exercisePerformance.findMany({
      where: { exerciseId: exerciseAId, studentId: studentAId },
      select: { id: true },
    });
    expect(performanceRecords.map((record: { id: string }) => record.id).sort()).toEqual(
      ownPerformanceIds.map((record) => record.id).sort()
    );
  });
});
