import { createHmac, randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createMercadoPagoOrder: vi.fn(),
  getMercadoPagoOrder: vi.fn(),
  cancelMercadoPagoOrder: vi.fn(),
}));

vi.mock("../services/payment/mercado-pago.client", () => ({
  createMercadoPagoOrder: mocks.createMercadoPagoOrder,
  getMercadoPagoOrder: mocks.getMercadoPagoOrder,
  cancelMercadoPagoOrder: mocks.cancelMercadoPagoOrder,
}));

import { prisma } from "../lib/prisma";
import {
  createPersistedIntegrationSession,
  getPersistedIntegrationSessionId,
} from "../utils/integration-session";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { paymentRoutes } from "../routes/payment.routes";
import { enrollmentRoutes } from "../routes/enrollment.routes";

const JWT_SECRET = "evocore-mercado-pago-integration-jwt";
const WEBHOOK_SECRET = "evocore-mercado-pago-integration-webhook";
const ORDER_ID = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
const CANCEL_ORDER_ID = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;

let server: Server;
let baseUrl: string;
let adminUserId = "";
let studentUserId = "";
let otherStudentUserId = "";
let studentId = "";
let otherStudentId = "";
let paymentId = "";
let otherPaymentId = "";
let enrollmentPlanId = "";
let pendingEnrollmentId = "";
let gymId = "";
const webhookResourceIds: string[] = [];
const additionalPaymentIds: string[] = [];

function createToken(userId: string, role: "ADMIN" | "STUDENT" = "STUDENT") {
  return jwt.sign({ id: userId, role, sid: getPersistedIntegrationSessionId(userId) }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
}

async function createUser(name: string, role: "ADMIN" | "STUDENT" = "STUDENT") {
  return prisma.user.create({
    data: {
      name,
      email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${randomUUID()}@integration.evocore.test`,
      password: "not-a-real-password-hash",
      role,
      active: true,
    },
    select: { id: true },
  });
}

async function apiRequest(path: string, token?: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);

  return fetch(`${baseUrl}${path}`, {
    ...init,
    headers,
  });
}

function signedHeader(dataId: string, requestId: string, timestamp: string) {
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const v1 = createHmac("sha256", WEBHOOK_SECRET)
    .update(manifest)
    .digest("hex");

  return `ts=${timestamp},v1=${v1}`;
}

function webhookRequest(
  orderId: string,
  eventId: string,
  options: { signature?: string; requestId?: string } = {}
) {
  webhookResourceIds.push(orderId);
  const requestId = options.requestId ?? randomUUID();
  const timestamp = String(Date.now());

  return {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-request-id": requestId,
      "x-signature":
        options.signature ?? signedHeader(orderId, requestId, timestamp),
    },
    body: JSON.stringify({
      id: eventId,
      type: "order",
      action: "order.processed",
      data: { id: orderId },
    }),
  } satisfies RequestInit;
}

describe("PostgreSQL integration: Mercado Pago Checkout Pro", () => {
  beforeEach(() => {
    mocks.createMercadoPagoOrder.mockReset();
    mocks.getMercadoPagoOrder.mockReset();
    mocks.cancelMercadoPagoOrder.mockReset();
  });

  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", WEBHOOK_SECRET);

    const gym = await prisma.gym.create({ data: { name: `Mercado Pago integration gym ${randomUUID()}` }, select: { id: true } });
    gymId = gym.id;
    const [adminUser, studentUser, otherStudentUser] = await Promise.all([
      createUser("Mercado Pago Admin", "ADMIN"),
      createUser("Mercado Pago Student"),
      createUser("Mercado Pago Other Student"),
    ]);
    adminUserId = adminUser.id;
    studentUserId = studentUser.id;
    otherStudentUserId = otherStudentUser.id;

    await Promise.all(
      [adminUserId, studentUserId, otherStudentUserId].map(createPersistedIntegrationSession)
    );

    const [student, otherStudent] = await Promise.all([
      prisma.student.create({
        data: { userId: studentUserId, active: true },
        select: { id: true },
      }),
      prisma.student.create({
        data: { userId: otherStudentUserId, active: true },
        select: { id: true },
      }),
    ]);
    studentId = student.id;
    otherStudentId = otherStudent.id;
    await prisma.user.update({ where: { id: adminUserId }, data: { gyms: { connect: { id: gymId } } } });
    await prisma.student.updateMany({ where: { id: { in: [studentId, otherStudentId] } }, data: { gymId } });

    const [payment, otherPayment] = await Promise.all([
      prisma.payment.create({
        data: {
          studentId,
          gymId,
          amount: 49.9,
          dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
      prisma.payment.create({
        data: {
          studentId: otherStudentId,
          gymId,
          amount: 89.9,
          dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
    ]);
    paymentId = payment.id;
    otherPaymentId = otherPayment.id;

    const app = express();
    app.use(requestIdMiddleware);
    app.use(express.json());
    app.use("/api/payments", paymentRoutes);
    app.use("/api/enrollments", enrollmentRoutes);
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
      if (pendingEnrollmentId) {
        const enrollmentPayments = await prisma.payment.findMany({
          where: { enrollmentId: pendingEnrollmentId },
          select: { id: true },
        });
        const enrollmentPaymentIds = enrollmentPayments.map(({ id }) => id);
        if (enrollmentPaymentIds.length) {
          await prisma.auditLog.deleteMany({
            where: { entityId: { in: enrollmentPaymentIds } },
          });
          await prisma.paymentCheckoutAttempt.deleteMany({
            where: { paymentId: { in: enrollmentPaymentIds } },
          });
          await prisma.payment.deleteMany({
            where: { id: { in: enrollmentPaymentIds } },
          });
        }
        await prisma.enrollment.deleteMany({ where: { id: pendingEnrollmentId } });
      }
      if (enrollmentPlanId) {
        await prisma.membershipPlan.deleteMany({ where: { id: enrollmentPlanId } });
      }

      const paymentIds = [paymentId, otherPaymentId, ...additionalPaymentIds].filter(Boolean);
      const cleanupStudentIds = [studentId, otherStudentId].filter(Boolean);
      const remainingStudentPayments = cleanupStudentIds.length
        ? await prisma.payment.findMany({
            where: { studentId: { in: cleanupStudentIds } },
            select: { id: true },
          })
        : [];
      const allPaymentIds = Array.from(
        new Set([...paymentIds, ...remainingStudentPayments.map(({ id }) => id)])
      );

      if (webhookResourceIds.length) {
        await prisma.mercadoPagoWebhookEvent.deleteMany({
          where: { resourceId: { in: webhookResourceIds } },
        });
      }

      if (allPaymentIds.length) {
        await prisma.auditLog.deleteMany({
          where: { entityId: { in: allPaymentIds } },
        });
        await prisma.paymentCheckoutAttempt.deleteMany({
          where: { paymentId: { in: allPaymentIds } },
        });
        await prisma.payment.deleteMany({
          where: { id: { in: allPaymentIds } },
        });
      }

      const userIds = [adminUserId, studentUserId, otherStudentUserId].filter(Boolean);
      if (studentId || otherStudentId) {
        await prisma.student.deleteMany({
          where: { id: { in: [studentId, otherStudentId].filter(Boolean) } },
        });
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

  it("creates a single idempotent checkout and restricts invoices to their owner", async () => {
    mocks.createMercadoPagoOrder.mockResolvedValue({
      id: ORDER_ID,
      type: "online",
      status: "created",
      status_detail: "created",
      external_reference: paymentId,
      total_amount: "49.90",
      checkout_url: `https://www.mercadopago.com.br/checkout/v1/redirect?order_id=${ORDER_ID}`,
    });

    const token = createToken(studentUserId);
    const checkoutPath = `/api/payments/${paymentId}/checkout`;

    const response = await apiRequest(checkoutPath, token, { method: "POST" });
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body.data).toMatchObject({
      provider: "MERCADO_PAGO",
      orderId: ORDER_ID,
      checkoutUrl: `https://www.mercadopago.com.br/checkout/v1/redirect?order_id=${ORDER_ID}`,
    });

    expect(mocks.createMercadoPagoOrder).toHaveBeenCalledOnce();
    expect(mocks.createMercadoPagoOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        paymentId,
        amount: "49.90",
        payerEmail: expect.stringMatching(/@integration\.evocore\.test$/),
        idempotencyKey: expect.any(String),
      })
    );

    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId },
    });
    expect(attempt.externalOrderId).toBe(ORDER_ID);
    expect(attempt.checkoutUrl).toBe(body.data.checkoutUrl);

    const repeatedResponse = await apiRequest(
      checkoutPath,
      token,
      { method: "POST" }
    );
    expect(repeatedResponse.status).toBe(200);
    expect((await repeatedResponse.json()).data.orderId).toBe(ORDER_ID);
    expect(mocks.createMercadoPagoOrder).toHaveBeenCalledOnce();

    const foreignResponse = await apiRequest(
      `/api/payments/${otherPaymentId}/checkout`,
      token,
      { method: "POST" }
    );
    expect(foreignResponse.status).toBe(404);
    expect(await foreignResponse.json()).toMatchObject({
      success: false,
      code: "RESOURCE_NOT_FOUND",
    });
    expect(mocks.createMercadoPagoOrder).toHaveBeenCalledOnce();
  });

  it("cancels the remote order before cancelling its local invoice", async () => {
    mocks.createMercadoPagoOrder.mockResolvedValue({
      id: CANCEL_ORDER_ID,
      type: "online",
      status: "created",
      status_detail: "created",
      external_reference: otherPaymentId,
      total_amount: "89.90",
      checkout_url: `https://www.mercadopago.com.br/checkout/v1/redirect?order_id=${CANCEL_ORDER_ID}`,
    });

    const checkoutResponse = await apiRequest(
      `/api/payments/${otherPaymentId}/checkout`,
      createToken(otherStudentUserId),
      { method: "POST" }
    );
    expect(checkoutResponse.status).toBe(200);

    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: CANCEL_ORDER_ID,
      type: "online",
      status: "created",
      status_detail: "created",
      external_reference: otherPaymentId,
      total_amount: "89.90",
    });
    mocks.cancelMercadoPagoOrder.mockResolvedValue({
      id: CANCEL_ORDER_ID,
      type: "online",
      status: "canceled",
      status_detail: "canceled",
      external_reference: otherPaymentId,
      total_amount: "89.90",
    });

    const cancelResponse = await apiRequest(
      `/api/payments/${otherPaymentId}/cancel`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );

    expect(cancelResponse.status).toBe(200);
    expect((await cancelResponse.json()).data.status).toBe("CANCELLED");
    expect(mocks.getMercadoPagoOrder).toHaveBeenCalledWith(CANCEL_ORDER_ID);
    expect(mocks.cancelMercadoPagoOrder).toHaveBeenCalledWith(
      CANCEL_ORDER_ID,
      expect.stringMatching(/-cancel$/)
    );

    const localPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: otherPaymentId },
    });
    expect(localPayment.status).toBe("CANCELLED");

    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: otherPaymentId },
    });
    expect(attempt.providerStatus).toBe("canceled");
  });

  it("rejects forged webhook signatures before querying the provider", async () => {
    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${ORDER_ID}`,
      undefined,
      webhookRequest(ORDER_ID, `evt-${randomUUID()}`, {
        signature: "ts=123,v1=forged",
      })
    );

    expect(response.status).toBe(401);
    expect(mocks.getMercadoPagoOrder).not.toHaveBeenCalled();
  });

  it("confirms payment from the authoritative order and deduplicates webhook delivery", async () => {
    const eventId = `evt-${randomUUID()}`;

    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: ORDER_ID,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: paymentId,
      total_amount: "49.90",
      total_paid_amount: "49.90",
      currency: "BRL",
      last_updated_date: new Date().toISOString(),
      transactions: {
        payments: [
          {
            id: "MP-PAYMENT-123",
            amount: "49.90",
            paid_amount: "49.90",
            status: "processed",
            status_detail: "accredited",
          },
        ],
      },
    });

    const path = `/api/payments/mercado-pago/webhook?data.id=${ORDER_ID}`;
    const firstResponse = await apiRequest(
      path,
      undefined,
      webhookRequest(ORDER_ID, eventId)
    );
    expect(firstResponse.status).toBe(200);

    const paidPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
    });
    expect(paidPayment.status).toBe("PAID");
    expect(paidPayment.paidAt).not.toBeNull();

    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId },
    });
    expect(attempt.providerPaymentId).toBe("MP-PAYMENT-123");
    expect(attempt.providerStatus).toBe("processed");

    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: "PAYMENT",
        entityId: paymentId,
        action: "PAYMENT_MARKED_PAID",
      },
    });
    expect(audit?.metadata).toMatchObject({
      source: "MERCADO_PAGO",
      providerOrderId: ORDER_ID,
      providerPaymentId: "MP-PAYMENT-123",
    });

    const repeatedResponse = await apiRequest(
      path,
      undefined,
      webhookRequest(ORDER_ID, eventId)
    );
    expect(repeatedResponse.status).toBe(200);
    expect(mocks.getMercadoPagoOrder).toHaveBeenCalledTimes(2);

    const auditCount = await prisma.auditLog.count({
      where: {
        entityType: "PAYMENT",
        entityId: paymentId,
        action: "PAYMENT_MARKED_PAID",
      },
    });
    expect(auditCount).toBe(1);
  });

  it("flags a provider payment approved after the local invoice was cancelled", async () => {
    const eventId = `evt-${randomUUID()}`;
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: CANCEL_ORDER_ID,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: otherPaymentId,
      total_amount: "89.90",
      total_paid_amount: "89.90",
      currency_id: "BRL",
      transactions: {
        payments: [
          {
            id: "MP-PAYMENT-CANCELLED-RACE",
            status: "processed",
            status_detail: "accredited",
          },
        ],
      },
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${CANCEL_ORDER_ID}`,
      undefined,
      webhookRequest(CANCEL_ORDER_ID, eventId)
    );

    expect(response.status).toBe(200);
    const cancelledPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: otherPaymentId },
    });
    expect(cancelledPayment.status).toBe("CANCELLED");

    const reconciliationAudit = await prisma.auditLog.findFirst({
      where: {
        entityType: "PAYMENT",
        entityId: otherPaymentId,
        action: "PAYMENT_RECONCILIATION_REQUIRED",
      },
    });
    expect(reconciliationAudit?.metadata).toMatchObject({
      source: "MERCADO_PAGO",
      reason: "paid_after_local_cancellation",
      providerOrderId: CANCEL_ORDER_ID,
    });
  });

  it("does not settle an invoice when the provider amount differs", async () => {
    const mismatchPayment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 75,
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });

    const mismatchOrderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    const attempt = await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: mismatchPayment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: mismatchOrderId,
        checkoutUrl: "https://www.mercadopago.com.br/checkout/test",
        providerStatus: "created",
      },
    });

    const eventId = `evt-${randomUUID()}`;
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: mismatchOrderId,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: mismatchPayment.id,
      total_amount: "15.00",
      total_paid_amount: "15.00",
      currency: "BRL",
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${mismatchOrderId}`,
      undefined,
      webhookRequest(mismatchOrderId, eventId)
    );
    expect(response.status).toBe(200);

    const unchanged = await prisma.payment.findUniqueOrThrow({
      where: { id: mismatchPayment.id },
    });
    expect(unchanged.status).toBe("PENDING");

    const updatedAttempt = await prisma.paymentCheckoutAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    expect(updatedAttempt.providerStatusDetail).toBe(
      "local_order_validation_mismatch"
    );

    await prisma.paymentCheckoutAttempt.deleteMany({
      where: { paymentId: mismatchPayment.id },
    });
    await prisma.payment.delete({ where: { id: mismatchPayment.id } });
  });

  it("rejects webhook settlement when payment and student belong to different gyms", async () => {
    const [paymentGym, studentGym] = await Promise.all([
      prisma.gym.create({ data: { name: `Payment gym ${randomUUID()}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Student gym ${randomUUID()}` }, select: { id: true } }),
    ]);
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId: paymentGym.id,
        amount: 46.8,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;

    try {
      await prisma.student.update({
        where: { id: studentId },
        data: { gymId: studentGym.id },
      });
      await prisma.paymentCheckoutAttempt.create({
        data: {
          paymentId: payment.id,
          idempotencyKey: randomUUID(),
          externalOrderId: orderId,
          checkoutUrl: "https://www.mercadopago.com.br/checkout/test",
          providerStatus: "created",
        },
      });
      mocks.getMercadoPagoOrder.mockResolvedValue({
        id: orderId,
        type: "online",
        status: "processed",
        status_detail: "accredited",
        external_reference: payment.id,
        total_amount: "46.80",
        total_paid_amount: "46.80",
        currency: "BRL",
      });

      const response = await apiRequest(
        `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
        undefined,
        webhookRequest(orderId, `evt-${randomUUID()}`)
      );

      expect(response.status).toBe(200);
      const unchanged = await prisma.payment.findUniqueOrThrow({
        where: { id: payment.id },
      });
      expect(unchanged.status).toBe("PENDING");
      expect(unchanged.paidAt).toBeNull();

      const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
        where: { paymentId: payment.id },
      });
      expect(attempt.providerStatusDetail).toBe("local_order_validation_mismatch");
    } finally {
      await prisma.mercadoPagoWebhookEvent.deleteMany({ where: { resourceId: orderId } });
      await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
      await prisma.payment.delete({ where: { id: payment.id } });
      await prisma.student.update({
        where: { id: studentId },
        data: { gymId },
      });
      await prisma.gym.deleteMany({
        where: { id: { in: [paymentGym.id, studentGym.id] } },
      });
    }
  });


  it("does not settle or activate an enrollment when its plan belongs to another gym", async () => {
    const [gymA, gymB] = await Promise.all([
      prisma.gym.create({ data: { name: `Webhook enrollment gym A ${randomUUID()}` }, select: { id: true } }),
      prisma.gym.create({ data: { name: `Webhook enrollment gym B ${randomUUID()}` }, select: { id: true } }),
    ]);
    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Foreign gym webhook plan ${randomUUID()}`,
        price: 46.8,
        durationMonths: 2,
        gymId: gymB.id,
      },
      select: { id: true },
    });
    const enrollment = await prisma.enrollment.create({
      data: {
        studentId,
        planId: plan.id,
        gymId: gymA.id,
        startDate: new Date(),
        endDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
        status: "PENDING",
        billingAmount: 46.8,
        billingInstallments: 2,
      },
      select: { id: true },
    });
    const payment = await prisma.payment.create({
      data: {
        studentId,
        enrollmentId: enrollment.id,
        gymId: gymA.id,
        installmentNumber: 1,
        amount: 46.8,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;

    try {
      await prisma.student.update({ where: { id: studentId }, data: { gymId: gymA.id } });
      await prisma.paymentCheckoutAttempt.create({
        data: {
          paymentId: payment.id,
          idempotencyKey: randomUUID(),
          externalOrderId: orderId,
          checkoutUrl: "https://www.mercadopago.com.br/checkout/test",
          providerStatus: "created",
        },
      });
      mocks.getMercadoPagoOrder.mockResolvedValue({
        id: orderId,
        type: "online",
        status: "processed",
        status_detail: "accredited",
        external_reference: payment.id,
        total_amount: "46.80",
        total_paid_amount: "46.80",
        currency: "BRL",
        last_updated_date: new Date().toISOString(),
      });

      const response = await apiRequest(
        `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
        undefined,
        webhookRequest(orderId, `evt-${randomUUID()}`)
      );

      expect(response.status).toBe(200);
      expect(await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }))
        .toMatchObject({ status: "PENDING", paidAt: null });
      expect(await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } }))
        .toMatchObject({ status: "PENDING" });
      expect(await prisma.paymentCheckoutAttempt.findFirstOrThrow({
        where: { paymentId: payment.id },
      })).toMatchObject({ providerStatusDetail: "local_order_validation_mismatch" });
      expect(await prisma.auditLog.count({
        where: { entityType: "PAYMENT", entityId: payment.id, action: "PAYMENT_MARKED_PAID" },
      })).toBe(0);
    } finally {
      await prisma.mercadoPagoWebhookEvent.deleteMany({ where: { resourceId: orderId } });
      await prisma.auditLog.deleteMany({ where: { entityId: payment.id } });
      await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
      await prisma.payment.delete({ where: { id: payment.id } });
      await prisma.enrollment.delete({ where: { id: enrollment.id } });
      await prisma.membershipPlan.delete({ where: { id: plan.id } });
      await prisma.student.update({ where: { id: studentId }, data: { gymId } });
      await prisma.gym.deleteMany({ where: { id: { in: [gymA.id, gymB.id] } } });
    }
  });

  it("does not mark an invoice paid when the provider reports an amount above the invoice", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 46.8,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    additionalPaymentIds.push(payment.id);

    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: payment.id,
      total_amount: "46.80",
      total_paid_amount: "46.81",
      currency: "BRL",
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const unchanged = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(unchanged.status).toBe("PENDING");
    expect(unchanged.paidAt).toBeNull();

    await prisma.mercadoPagoWebhookEvent.deleteMany({ where: { resourceId: orderId } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
    additionalPaymentIds.splice(additionalPaymentIds.indexOf(payment.id), 1);
  });

  it("rejects an authoritative order that does not explicitly confirm BRL currency", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 46.8,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    additionalPaymentIds.push(payment.id);

    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    const attempt = await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: payment.id,
      total_amount: "46.80",
      total_paid_amount: "46.80",
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const unchanged = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(unchanged.status).toBe("PENDING");
    const updatedAttempt = await prisma.paymentCheckoutAttempt.findUniqueOrThrow({
      where: { id: attempt.id },
    });
    expect(updatedAttempt.providerStatusDetail).toBe("local_order_validation_mismatch");

    await prisma.mercadoPagoWebhookEvent.deleteMany({ where: { resourceId: orderId } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
    additionalPaymentIds.splice(additionalPaymentIds.indexOf(payment.id), 1);
  });

  it("activates a student enrollment only after the first installment is confirmed by the signed provider webhook", async () => {
    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Webhook activation plan ${randomUUID()}`,
        price: 39.9,
        durationMonths: 3,
        gymId,
        active: true,
      },
      select: { id: true },
    });
    enrollmentPlanId = plan.id;

    const enrollmentResponse = await apiRequest(
      "/api/enrollments/me",
      createToken(studentUserId),
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ planId: enrollmentPlanId }),
      }
    );
    expect(enrollmentResponse.status).toBe(201);
    const enrollmentBody = await enrollmentResponse.json();
    pendingEnrollmentId = enrollmentBody.data.id;
    expect(enrollmentBody.data.status).toBe("PENDING");

    const installments = await prisma.payment.findMany({
      where: { enrollmentId: pendingEnrollmentId },
      orderBy: { installmentNumber: "asc" },
    });
    expect(installments).toHaveLength(3);
    expect(installments.map((item) => item.installmentNumber)).toEqual([1, 2, 3]);
    expect(installments.every((item) => item.status === "PENDING")).toBe(true);

    const firstInstallment = installments[0];
    const enrollmentOrderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    mocks.createMercadoPagoOrder.mockResolvedValue({
      id: enrollmentOrderId,
      type: "online",
      status: "created",
      status_detail: "created",
      external_reference: firstInstallment.id,
      total_amount: "39.90",
      checkout_url: `https://www.mercadopago.com.br/checkout/v1/redirect?order_id=${enrollmentOrderId}`,
    });

    const checkoutResponse = await apiRequest(
      `/api/payments/${firstInstallment.id}/checkout`,
      createToken(studentUserId),
      { method: "POST" }
    );
    expect(checkoutResponse.status).toBe(200);
    expect((await checkoutResponse.json()).data.orderId).toBe(enrollmentOrderId);

    const paidAt = new Date("2026-12-20T15:00:00.000Z");
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: enrollmentOrderId,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: firstInstallment.id,
      total_amount: "39.90",
      total_paid_amount: "39.90",
      currency: "BRL",
      last_updated_date: paidAt.toISOString(),
      transactions: {
        payments: [{
          id: `MP-PAYMENT-${randomUUID()}`,
          amount: "39.90",
          paid_amount: "39.90",
          status: "processed",
          status_detail: "accredited",
        }],
      },
    });

    const webhookResponse = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${enrollmentOrderId}`,
      undefined,
      webhookRequest(enrollmentOrderId, `evt-${randomUUID()}`)
    );
    expect(webhookResponse.status).toBe(200);

    const activatedEnrollment = await prisma.enrollment.findUniqueOrThrow({
      where: { id: pendingEnrollmentId },
    });
    expect(activatedEnrollment.status).toBe("ACTIVE");
    expect(activatedEnrollment.startDate.toISOString()).toBe(paidAt.toISOString());

    const updatedInstallments = await prisma.payment.findMany({
      where: { enrollmentId: pendingEnrollmentId },
      orderBy: { installmentNumber: "asc" },
    });
    expect(updatedInstallments[0].status).toBe("PAID");
    expect(updatedInstallments[0].paidAt?.toISOString()).toBe(paidAt.toISOString());
    expect(updatedInstallments.slice(1).every((item) => item.status === "PENDING")).toBe(true);
    expect(updatedInstallments[1].dueDate.toISOString()).toBe(
      new Date("2027-01-20T15:00:00.000Z").toISOString()
    );
    expect(updatedInstallments[2].dueDate.toISOString()).toBe(
      new Date("2027-02-20T15:00:00.000Z").toISOString()
    );
  });


  it("keeps an invoice pending when Mercado Pago reports a declined payment", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 62.5,
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
        providerStatus: "created",
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "failed",
      status_detail: "cc_rejected_other_reason",
      external_reference: payment.id,
      total_amount: "62.50",
      total_paid_amount: "0.00",
      currency: "BRL",
      last_updated_date: new Date().toISOString(),
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const unchanged = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(unchanged.status).toBe("PENDING");
    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: payment.id },
    });
    expect(attempt.providerStatus).toBe("failed");
    expect(await prisma.auditLog.count({
      where: { entityType: "PAYMENT", entityId: payment.id, action: "PAYMENT_MARKED_PAID" },
    })).toBe(0);

    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("does not settle an invoice while the Mercado Pago order is still pending", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 27.9,
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
        providerStatus: "created",
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "created",
      status_detail: "created",
      external_reference: payment.id,
      total_amount: "27.90",
      total_paid_amount: "0.00",
      currency: "BRL",
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const unchanged = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(unchanged.status).toBe("PENDING");
    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: payment.id },
    });
    expect(attempt.providerStatus).toBe("created");
    expect(await prisma.auditLog.count({
      where: { entityType: "PAYMENT", entityId: payment.id, action: "PAYMENT_MARKED_PAID" },
    })).toBe(0);

    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("retries an initially unmatched webhook after its checkout attempt becomes available", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 46.8,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    additionalPaymentIds.push(payment.id);

    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    const orderSnapshot = {
      id: orderId,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: payment.id,
      total_amount: "46.80",
      total_paid_amount: "46.80",
      currency: "BRL",
      last_updated_date: new Date().toISOString(),
      transactions: {
        payments: [{
          id: `MP-PAYMENT-${randomUUID()}`,
          status: "processed",
          status_detail: "accredited",
        }],
      },
    };
    mocks.getMercadoPagoOrder.mockResolvedValue(orderSnapshot);

    const webhookPath = `/api/payments/mercado-pago/webhook?data.id=${orderId}`;
    const firstResponse = await apiRequest(
      webhookPath,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );
    expect(firstResponse.status).toBe(503);
    expect(await prisma.mercadoPagoWebhookEvent.count({
      where: { resourceId: orderId },
    })).toBe(0);

    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
      },
    });

    const retryResponse = await apiRequest(
      webhookPath,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );
    expect(retryResponse.status).toBe(200);

    const reconciled = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(reconciled.status).toBe("PAID");
    expect(await prisma.mercadoPagoWebhookEvent.count({
      where: { resourceId: orderId },
    })).toBe(1);

    await prisma.auditLog.deleteMany({ where: { entityId: payment.id } });
    await prisma.mercadoPagoWebhookEvent.deleteMany({ where: { resourceId: orderId } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("marks a paid invoice as refunded after an authoritative full-refund webhook", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 54.9,
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        paidAt: new Date(),
        status: "PAID",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
        providerStatus: "processed",
        providerPaymentId: `MP-PAYMENT-${randomUUID()}`,
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "refunded",
      status_detail: "refunded",
      external_reference: payment.id,
      total_amount: "54.90",
      total_paid_amount: "54.90",
      currency: "BRL",
      last_updated_date: new Date().toISOString(),
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const refunded = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(refunded.status).toBe("REFUNDED");
    expect(await prisma.auditLog.count({
      where: { entityType: "PAYMENT", entityId: payment.id, action: "PAYMENT_REFUNDED" },
    })).toBe(1);

    await prisma.auditLog.deleteMany({ where: { entityId: payment.id } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("flags a chargeback for manual reconciliation without silently refunding the invoice", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 92.5,
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        paidAt: new Date(),
        status: "PAID",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
        providerStatus: "processed",
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "charged_back",
      status_detail: "charged_back",
      external_reference: payment.id,
      total_amount: "92.50",
      total_paid_amount: "92.50",
      currency: "BRL",
      last_updated_date: new Date().toISOString(),
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const unchanged = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(unchanged.status).toBe("PAID");
    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: payment.id },
    });
    expect(attempt.providerStatusDetail).toBe("chargeback_review_required");
    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: "PAYMENT",
        entityId: payment.id,
        action: "PAYMENT_RECONCILIATION_REQUIRED",
      },
    });
    expect(audit?.metadata).toMatchObject({
      source: "MERCADO_PAGO",
      reason: "chargeback",
      providerOrderId: orderId,
      providerStatus: "charged_back",
    });

    await prisma.auditLog.deleteMany({ where: { entityId: payment.id } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("flags a partial refund for reconciliation without treating the invoice as fully refunded", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 80,
        dueDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
        paidAt: new Date(),
        status: "PAID",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
        providerStatus: "processed",
      },
    });
    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "processed",
      status_detail: "partially_refunded",
      external_reference: payment.id,
      total_amount: "80.00",
      total_paid_amount: "80.00",
      currency: "BRL",
      last_updated_date: new Date().toISOString(),
    });

    const response = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${orderId}`,
      undefined,
      webhookRequest(orderId, `evt-${randomUUID()}`)
    );

    expect(response.status).toBe(200);
    const unchanged = await prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    expect(unchanged.status).toBe("PAID");
    const attempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: payment.id },
    });
    expect(attempt.providerStatusDetail).toBe("partial_refund_review_required");
    const audit = await prisma.auditLog.findFirst({
      where: {
        entityType: "PAYMENT",
        entityId: payment.id,
        action: "PAYMENT_RECONCILIATION_REQUIRED",
      },
    });
    expect(audit?.metadata).toMatchObject({
      source: "MERCADO_PAGO",
      reason: "partial_refund",
      providerOrderId: orderId,
    });

    await prisma.auditLog.deleteMany({ where: { entityId: payment.id } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });


  it("processes concurrent deliveries of the same approved webhook exactly once", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 67.5,
        dueDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    const updatedAt = new Date().toISOString();

    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: orderId,
        providerStatus: "created",
      },
    });

    mocks.getMercadoPagoOrder.mockResolvedValue({
      id: orderId,
      type: "online",
      status: "processed",
      status_detail: "accredited",
      external_reference: payment.id,
      total_amount: "67.50",
      total_paid_amount: "67.50",
      currency: "BRL",
      last_updated_date: updatedAt,
      transactions: {
        payments: [{
          id: `MP-PAYMENT-${randomUUID()}`,
          status: "processed",
          status_detail: "accredited",
        }],
      },
    });

    const webhookPath = `/api/payments/mercado-pago/webhook?data.id=${orderId}`;
    const [firstResponse, secondResponse] = await Promise.all([
      apiRequest(webhookPath, undefined, webhookRequest(orderId, `evt-${randomUUID()}`)),
      apiRequest(webhookPath, undefined, webhookRequest(orderId, `evt-${randomUUID()}`)),
    ]);

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);

    const settled = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(settled.status).toBe("PAID");
    expect(await prisma.auditLog.count({
      where: {
        entityType: "PAYMENT",
        entityId: payment.id,
        action: "PAYMENT_MARKED_PAID",
      },
    })).toBe(1);
    expect(await prisma.mercadoPagoWebhookEvent.count({
      where: { resourceId: orderId },
    })).toBe(1);

    await prisma.auditLog.deleteMany({ where: { entityId: payment.id } });
    await prisma.mercadoPagoWebhookEvent.deleteMany({ where: { resourceId: orderId } });
    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });


  it("reuses the persisted idempotency key after an uncertain provider failure", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 72.4,
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const checkoutPath = `/api/payments/${payment.id}/checkout`;
    const token = createToken(studentUserId);

    mocks.createMercadoPagoOrder
      .mockRejectedValueOnce(new Error("Provider response timed out"))
      .mockResolvedValueOnce({
        id: `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`,
        type: "online",
        status: "created",
        status_detail: "created",
        external_reference: payment.id,
        total_amount: "72.40",
        checkout_url: "https://www.mercadopago.com.br/checkout/retry",
      });

    const failedResponse = await apiRequest(checkoutPath, token, { method: "POST" });
    expect(failedResponse.status).toBe(500);

    const persistedAttempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: payment.id },
    });
    expect(persistedAttempt.externalOrderId).toBeNull();

    const retryResponse = await apiRequest(checkoutPath, token, { method: "POST" });
    expect(retryResponse.status).toBe(200);

    const calls = mocks.createMercadoPagoOrder.mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][0].idempotencyKey).toBe(calls[1][0].idempotencyKey);

    const attempts = await prisma.paymentCheckoutAttempt.findMany({
      where: { paymentId: payment.id },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].externalOrderId).toBe((await retryResponse.json()).data.orderId);

    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("serializes concurrent checkout requests with one persisted provider idempotency key", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 63.2,
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    const orderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;

    mocks.createMercadoPagoOrder.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40));
      return {
        id: orderId,
        type: "online",
        status: "created",
        status_detail: "created",
        external_reference: payment.id,
        total_amount: "63.20",
        checkout_url: `https://www.mercadopago.com.br/checkout/v1/redirect?order_id=${orderId}`,
      };
    });

    const checkoutPath = `/api/payments/${payment.id}/checkout`;
    const token = createToken(studentUserId);
    const [firstResponse, secondResponse] = await Promise.all([
      apiRequest(checkoutPath, token, { method: "POST" }),
      apiRequest(checkoutPath, token, { method: "POST" }),
    ]);

    expect(firstResponse.status).toBe(200);
    expect(secondResponse.status).toBe(200);
    const [firstBody, secondBody] = await Promise.all([
      firstResponse.json(),
      secondResponse.json(),
    ]);
    expect(firstBody.data.orderId).toBe(orderId);
    expect(secondBody.data.orderId).toBe(orderId);

    const calls = mocks.createMercadoPagoOrder.mock.calls;
    expect(calls.length).toBeGreaterThanOrEqual(1);
    expect(calls.every((call) =>
      call[0].idempotencyKey === calls[0][0].idempotencyKey
    )).toBe(true);

    const attempts = await prisma.paymentCheckoutAttempt.findMany({
      where: { paymentId: payment.id },
    });
    expect(attempts).toHaveLength(1);
    expect(attempts[0].externalOrderId).toBe(orderId);

    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });

  it("does not cancel an invoice while checkout creation has an uncertain outcome", async () => {
    const payment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 58.7,
        dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        idempotencyKey: randomUUID(),
      },
    });

    const response = await apiRequest(
      `/api/payments/${payment.id}/cancel`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      success: false,
      code: "PAYMENT_CHECKOUT_CREATION_IN_PROGRESS",
    });
    const unchanged = await prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
    });
    expect(unchanged.status).toBe("PENDING");
    expect(mocks.cancelMercadoPagoOrder).not.toHaveBeenCalled();

    await prisma.paymentCheckoutAttempt.deleteMany({ where: { paymentId: payment.id } });
    await prisma.payment.delete({ where: { id: payment.id } });
  });


  it("preserves an approved provider payment when webhook confirmation races with checkout cancellation", async () => {
    const racePayment = await prisma.payment.create({
      data: {
        studentId,
        gymId,
        amount: 67.4,
        dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
        status: "PENDING",
      },
      select: { id: true },
    });
    additionalPaymentIds.push(racePayment.id);

    const raceOrderId = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;
    await prisma.paymentCheckoutAttempt.create({
      data: {
        paymentId: racePayment.id,
        idempotencyKey: randomUUID(),
        externalOrderId: raceOrderId,
        checkoutUrl: "https://www.mercadopago.com.br/checkout/race",
        providerStatus: "created",
      },
    });

    let resolveCancellation!: (value: unknown) => void;
    mocks.cancelMercadoPagoOrder.mockImplementation(
      () => new Promise((resolve) => { resolveCancellation = resolve; })
    );
    mocks.getMercadoPagoOrder
      .mockResolvedValueOnce({
        id: raceOrderId,
        type: "online",
        status: "created",
        status_detail: "created",
        external_reference: racePayment.id,
        total_amount: "67.40",
      })
      .mockResolvedValueOnce({
        id: raceOrderId,
        type: "online",
        status: "processed",
        status_detail: "accredited",
        external_reference: racePayment.id,
        total_amount: "67.40",
        total_paid_amount: "67.40",
        currency_id: "BRL",
        last_updated_date: new Date().toISOString(),
        transactions: {
          payments: [{
            id: "MP-PAYMENT-CANCEL-RACE",
            status: "processed",
            status_detail: "accredited",
          }],
        },
      });

    const cancellationPromise = apiRequest(
      `/api/payments/${racePayment.id}/cancel`,
      createToken(adminUserId, "ADMIN"),
      { method: "PATCH" }
    );

    await vi.waitFor(() => {
      expect(mocks.cancelMercadoPagoOrder).toHaveBeenCalledOnce();
    });

    const webhookResponse = await apiRequest(
      `/api/payments/mercado-pago/webhook?data.id=${raceOrderId}`,
      undefined,
      webhookRequest(raceOrderId, `evt-${randomUUID()}`)
    );
    expect(webhookResponse.status).toBe(200);

    const paidDuringRace = await prisma.payment.findUniqueOrThrow({
      where: { id: racePayment.id },
    });
    expect(paidDuringRace.status).toBe("PAID");

    resolveCancellation({
      id: raceOrderId,
      type: "online",
      status: "canceled",
      status_detail: "canceled",
      external_reference: racePayment.id,
      total_amount: "67.40",
    });

    const cancellationResponse = await cancellationPromise;
    expect(cancellationResponse.status).toBe(409);
    expect(await cancellationResponse.json()).toMatchObject({
      success: false,
      code: "PAYMENT_NOT_CANCELLABLE",
    });

    const finalPayment = await prisma.payment.findUniqueOrThrow({
      where: { id: racePayment.id },
    });
    expect(finalPayment.status).toBe("PAID");

    const finalAttempt = await prisma.paymentCheckoutAttempt.findFirstOrThrow({
      where: { paymentId: racePayment.id },
    });
    expect(finalAttempt.providerStatus).toBe("processed");
    expect(finalAttempt.providerPaymentId).toBe("MP-PAYMENT-CANCEL-RACE");
  });


  it("preserves past-due pending installments when an enrollment is cancelled", async () => {
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Cancellation test ${randomUUID()}`,
        price: 100,
        durationMonths: 2,
        gymId,
      },
      select: { id: true },
    });
    const enrollment = await prisma.enrollment.create({
      data: {
        studentId,
        planId: plan.id,
        gymId,
        startDate: today,
        endDate: new Date(today.getTime() + 60 * 24 * 60 * 60 * 1000),
        status: "ACTIVE",
        billingAmount: 100,
        billingInstallments: 2,
      },
      select: { id: true },
    });
    const [pastDue, future] = await Promise.all([
      prisma.payment.create({
        data: {
          studentId,
          gymId,
          enrollmentId: enrollment.id,
          installmentNumber: 1,
          amount: 100,
          dueDate: new Date(today.getTime() - 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
      prisma.payment.create({
        data: {
          studentId,
          gymId,
          enrollmentId: enrollment.id,
          installmentNumber: 2,
          amount: 100,
          dueDate: new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
    ]);

    try {
      const response = await apiRequest(
        `/api/enrollments/${enrollment.id}/cancel`,
        createToken(adminUserId, "ADMIN"),
        { method: "PATCH" }
      );
      expect(response.status).toBe(200);

      const [updatedEnrollment, pastDuePayment, futurePayment] = await Promise.all([
        prisma.enrollment.findUniqueOrThrow({ where: { id: enrollment.id } }),
        prisma.payment.findUniqueOrThrow({ where: { id: pastDue.id } }),
        prisma.payment.findUniqueOrThrow({ where: { id: future.id } }),
      ]);
      expect(updatedEnrollment.status).toBe("CANCELLED");
      expect(pastDuePayment.status).toBe("PENDING");
      expect(futurePayment.status).toBe("CANCELLED");
    } finally {
      await prisma.payment.deleteMany({
        where: { id: { in: [pastDue.id, future.id] } },
      });
      await prisma.enrollment.delete({ where: { id: enrollment.id } });
      await prisma.membershipPlan.delete({ where: { id: plan.id } });
    }
  });

});
