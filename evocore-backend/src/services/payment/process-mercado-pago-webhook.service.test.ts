import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getOrder: vi.fn(),
  findWebhookEvent: vi.fn(),
  findAttempt: vi.fn(),
  findCurrentPayment: vi.fn(),
  updateAttempt: vi.fn(),
  createWebhookEvent: vi.fn(),
  updatePayment: vi.fn(),
  updatePayments: vi.fn(),
  updateEnrollment: vi.fn(),
  createAuditLog: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    mercadoPagoWebhookEvent: { findUnique: mocks.findWebhookEvent },
    paymentCheckoutAttempt: { findUnique: mocks.findAttempt },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./mercado-pago.client", () => ({
  getMercadoPagoOrder: mocks.getOrder,
}));

import { processMercadoPagoOrderWebhook } from "./process-mercado-pago-webhook.service";

const payment = {
  id: "payment-1",
  studentId: "student-1",
  gymId: "gym-1",
  amount: "100.00",
  status: "PAID",
  paidAt: new Date("2026-12-10T10:00:00.000Z"),
  enrollmentId: null as string | null,
  installmentNumber: null as number | null,
  student: { id: "student-1", gymId: "gym-1" },
  enrollment: null,
};

const attempt = {
  id: "attempt-1",
  paymentId: "payment-1",
  providerStatusDetail: null as string | null,
  payment,
};

function makeOrder(overrides: Record<string, unknown> = {}) {
  return {
    id: "order-1",
    type: "online",
    status: "processed",
    status_detail: "accredited",
    external_reference: "payment-1",
    total_amount: "100.00",
    total_paid_amount: "100.00",
    currency: "BRL",
    last_updated_date: "2026-12-10T10:00:00.000Z",
    transactions: {
      payments: [
        { id: "provider-payment-1", status: "processed", status_detail: "accredited" },
      ],
      refunds: [],
    },
    ...overrides,
  };
}

describe("processMercadoPagoOrderWebhook refund reconciliation", () => {
  let tx: Record<string, any>;

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findWebhookEvent.mockResolvedValue(null);
    mocks.findAttempt.mockResolvedValue(attempt);
    mocks.findCurrentPayment.mockResolvedValue(payment);
    mocks.updateAttempt.mockResolvedValue({});
    mocks.createWebhookEvent.mockResolvedValue({});
    mocks.updatePayment.mockResolvedValue({ ...payment, status: "REFUNDED" });
    mocks.updatePayments.mockResolvedValue({ count: 2 });
    mocks.updateEnrollment.mockResolvedValue({ count: 1 });
    mocks.createAuditLog.mockResolvedValue({});
    mocks.queryRaw.mockResolvedValue([{ id: "payment-1" }]);

    tx = {
      $queryRaw: mocks.queryRaw,
      payment: {
        findUnique: mocks.findCurrentPayment,
        update: mocks.updatePayment,
        updateMany: mocks.updatePayments,
      },
      paymentCheckoutAttempt: { update: mocks.updateAttempt },
      mercadoPagoWebhookEvent: {
        findUnique: mocks.findWebhookEvent,
        create: mocks.createWebhookEvent,
      },
      enrollment: { updateMany: mocks.updateEnrollment },
      auditLog: { create: mocks.createAuditLog },
    };

    mocks.transaction.mockImplementation(async (callback) => callback(tx));
  });

  it("distinguishes changed refund snapshots even when the provider timestamp is unchanged", async () => {
    const firstOrder = makeOrder({
      status_detail: "partially_refunded",
      last_updated_date: "2026-12-10T10:00:00.000Z",
      transactions: {
        payments: [
          {
            id: "provider-payment-1",
            status: "processed",
            status_detail: "partially_refunded",
            refunded_amount: "20.00",
          },
        ],
        refunds: [
          { id: "refund-1", transaction_id: "provider-payment-1", amount: "20.00", status: "processed" },
        ],
      },
    });
    const secondOrder = makeOrder({
      status_detail: "partially_refunded",
      last_updated_date: "2026-12-10T10:00:00.000Z",
      transactions: {
        payments: [
          {
            id: "provider-payment-1",
            status: "processed",
            status_detail: "partially_refunded",
            refunded_amount: "35.00",
          },
        ],
        refunds: [
          { id: "refund-1", transaction_id: "provider-payment-1", amount: "20.00", status: "processed" },
          { id: "refund-2", transaction_id: "provider-payment-1", amount: "15.00", status: "processed" },
        ],
      },
    });

    mocks.getOrder.mockResolvedValueOnce(firstOrder).mockResolvedValueOnce(secondOrder);

    await processMercadoPagoOrderWebhook({ resourceId: "order-1", eventType: "order" });
    await processMercadoPagoOrderWebhook({ resourceId: "order-1", eventType: "order" });

    const initialFingerprints = mocks.findWebhookEvent.mock.calls
      .filter((call) => call[0]?.where?.id)
      .map((call) => call[0].where.id);

    expect(initialFingerprints[0]).not.toBe(initialFingerprints[2]);
    expect(mocks.createAuditLog).toHaveBeenCalledTimes(2);
  });

  it("does not regress a settled payment when an old pending snapshot is delivered", async () => {
    mocks.getOrder.mockResolvedValue(
      makeOrder({
        status: "processing",
        status_detail: "in_process",
        total_paid_amount: "0.00",
        last_updated_date: "2026-12-09T08:00:00.000Z",
      })
    );

    const result = await processMercadoPagoOrderWebhook({
      resourceId: "order-1",
      eventType: "order",
    });

    expect(result).toMatchObject({ matched: true, paid: false, status: "processing" });
    expect(mocks.updatePayment).not.toHaveBeenCalled();
    expect(mocks.createWebhookEvent).toHaveBeenCalledOnce();
  });

  it("flags partial refunds for reconciliation without marking the invoice fully refunded", async () => {
    mocks.getOrder.mockResolvedValue(
      makeOrder({
        status_detail: "partially_refunded",
        transactions: {
          payments: [
            {
              id: "provider-payment-1",
              status: "processed",
              status_detail: "partially_refunded",
              refunded_amount: "25.00",
            },
          ],
          refunds: [
            { id: "refund-1", transaction_id: "provider-payment-1", amount: "25.00", status: "processed" },
          ],
        },
      })
    );

    const result = await processMercadoPagoOrderWebhook({
      resourceId: "order-1",
      eventType: "order",
    });

    expect(result).toMatchObject({
      matched: true,
      reconciliationRequired: true,
      refundedAmount: "25.00",
    });
    expect(mocks.updatePayment).not.toHaveBeenCalled();
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "PAYMENT_RECONCILIATION_REQUIRED",
        metadata: expect.objectContaining({
          reason: "partial_refund",
          refundedAmount: "25.00",
          refundIds: ["refund-1"],
          localPaymentStatus: "PAID",
        }),
      }),
    });
  });

  it("reconciles a full refund after local cancellation without changing CANCELLED", async () => {
    mocks.findCurrentPayment.mockResolvedValue({
      ...payment,
      status: "CANCELLED",
    });
    mocks.getOrder.mockResolvedValue(
      makeOrder({
        status: "refunded",
        status_detail: "refunded",
        total_paid_amount: "100.00",
      })
    );

    const result = await processMercadoPagoOrderWebhook({
      resourceId: "order-1",
      eventType: "order",
    });

    expect(result).toMatchObject({
      matched: true,
      reconciliationRequired: true,
      paymentStatus: "CANCELLED",
    });
    expect(mocks.updatePayment).not.toHaveBeenCalled();
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: expect.objectContaining({
        action: "PAYMENT_RECONCILIATION_REQUIRED",
        metadata: expect.objectContaining({
          reason: "refunded_after_local_cancellation",
        }),
      }),
    });
  });

  it("cancels only unpaid future installments when the initial installment is fully refunded", async () => {
    mocks.findCurrentPayment.mockResolvedValue({
      ...payment,
      enrollmentId: "enrollment-1",
      installmentNumber: 1,
      enrollment: {
        id: "enrollment-1",
        studentId: "student-1",
        gymId: "gym-1",
        plan: { gymId: "gym-1" },
      },
    });
    mocks.getOrder.mockResolvedValue(
      makeOrder({
        status: "refunded",
        status_detail: "refunded",
      })
    );

    const result = await processMercadoPagoOrderWebhook({
      resourceId: "order-1",
      eventType: "order",
    });

    expect(result).toMatchObject({
      matched: true,
      refunded: true,
      cancelledFutureInstallments: 2,
    });
    expect(mocks.updatePayment).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: { status: "REFUNDED" },
    });
    expect(mocks.updateEnrollment).toHaveBeenCalledWith({
      where: { id: "enrollment-1", status: { in: ["PENDING", "ACTIVE"] } },
      data: { status: "CANCELLED" },
    });
    expect(mocks.updatePayments).toHaveBeenCalledWith({
      where: {
        enrollmentId: "enrollment-1",
        id: { not: "payment-1" },
        status: { in: ["PENDING", "OVERDUE"] },
      },
      data: { status: "CANCELLED" },
    });
  });
});
