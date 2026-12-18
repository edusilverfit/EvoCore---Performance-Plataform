import { createHmac, randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createMercadoPagoOrder: vi.fn(),
  getMercadoPagoOrder: vi.fn(),
}));

vi.mock("../services/payment/mercado-pago.client", () => ({
  createMercadoPagoOrder: mocks.createMercadoPagoOrder,
  getMercadoPagoOrder: mocks.getMercadoPagoOrder,
}));

import { prisma } from "../lib/prisma";
import { errorMiddleware } from "../middlewares/error.middleware";
import { requestIdMiddleware } from "../middlewares/request-id.middleware";
import { paymentRoutes } from "../routes/payment.routes";

const JWT_SECRET = "evocore-mercado-pago-integration-jwt";
const WEBHOOK_SECRET = "evocore-mercado-pago-integration-webhook";
const ORDER_ID = `ORD${randomUUID().replace(/-/g, "").toUpperCase()}`;

let server: Server;
let baseUrl: string;
let studentUserId = "";
let otherStudentUserId = "";
let studentId = "";
let otherStudentId = "";
let paymentId = "";
let otherPaymentId = "";

function createToken(userId: string) {
  return jwt.sign({ id: userId, role: "STUDENT" }, JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "5m",
  });
}

async function createUser(name: string) {
  return prisma.user.create({
    data: {
      name,
      email: `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${randomUUID()}@integration.evocore.test`,
      password: "not-a-real-password-hash",
      role: "STUDENT",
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
  beforeAll(async () => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    vi.stubEnv("MERCADOPAGO_WEBHOOK_SECRET", WEBHOOK_SECRET);

    const [studentUser, otherStudentUser] = await Promise.all([
      createUser("Mercado Pago Student"),
      createUser("Mercado Pago Other Student"),
    ]);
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
      const paymentIds = [paymentId, otherPaymentId].filter(Boolean);

      if (paymentIds.length) {
        await prisma.paymentCheckoutAttempt.deleteMany({
          where: { paymentId: { in: paymentIds } },
        });
        await prisma.payment.deleteMany({
          where: { id: { in: paymentIds } },
        });
      }

      const userIds = [studentUserId, otherStudentUserId].filter(Boolean);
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
    expect(mocks.getMercadoPagoOrder).toHaveBeenCalledOnce();

    const auditCount = await prisma.auditLog.count({
      where: {
        entityType: "PAYMENT",
        entityId: paymentId,
        action: "PAYMENT_MARKED_PAID",
      },
    });
    expect(auditCount).toBe(1);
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
});
