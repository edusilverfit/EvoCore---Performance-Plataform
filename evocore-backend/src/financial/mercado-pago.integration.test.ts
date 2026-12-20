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
const webhookResourceIds: string[] = [];

function createToken(userId: string, role: "ADMIN" | "STUDENT" = "STUDENT") {
  return jwt.sign({ id: userId, role }, JWT_SECRET, {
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

    const [adminUser, studentUser, otherStudentUser] = await Promise.all([
      createUser("Mercado Pago Admin", "ADMIN"),
      createUser("Mercado Pago Student"),
      createUser("Mercado Pago Other Student"),
    ]);
    adminUserId = adminUser.id;
    studentUserId = studentUser.id;
    otherStudentUserId = otherStudentUser.id;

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

    const [payment, otherPayment] = await Promise.all([
      prisma.payment.create({
        data: {
          studentId,
          amount: 49.9,
          dueDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
          status: "PENDING",
        },
        select: { id: true },
      }),
      prisma.payment.create({
        data: {
          studentId: otherStudentId,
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

      const paymentIds = [paymentId, otherPaymentId].filter(Boolean);

      if (webhookResourceIds.length) {
        await prisma.mercadoPagoWebhookEvent.deleteMany({
          where: { resourceId: { in: webhookResourceIds } },
        });
      }

      if (paymentIds.length) {
        await prisma.auditLog.deleteMany({
          where: { entityId: { in: paymentIds } },
        });
        await prisma.paymentCheckoutAttempt.deleteMany({
          where: { paymentId: { in: paymentIds } },
        });
        await prisma.payment.deleteMany({
          where: { id: { in: paymentIds } },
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

  it("activates a student enrollment only after the first installment is confirmed by the signed provider webhook", async () => {
    const plan = await prisma.membershipPlan.create({
      data: {
        name: `Webhook activation plan ${randomUUID()}`,
        price: 39.9,
        durationMonths: 3,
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

});
