import { beforeEach, describe, expect, it, vi } from "vitest";
import { payPaymentService } from "./pay-payment.service";

const mocks = vi.hoisted(() => ({
  findPayment: vi.fn(),
  txFindPayment: vi.fn(),
  updatePayment: vi.fn(),
  findInstallments: vi.fn(),
  findEnrollment: vi.fn(),
  updateEnrollment: vi.fn(),
  createAuditLog: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  cancelCheckouts: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    payment: { findUnique: mocks.findPayment },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./cancel-mercado-pago-checkouts.service", () => ({
  cancelMercadoPagoCheckoutsForPayment: mocks.cancelCheckouts,
}));

describe("payPaymentService settlement consistency", () => {
  const pendingPayment = {
    id: "payment-1",
    status: "PENDING",
    gymId: "gym-1",
    enrollmentId: "enrollment-1",
    installmentNumber: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findPayment.mockResolvedValue({
      id: "payment-1",
      status: "PENDING",
    });
    mocks.txFindPayment.mockResolvedValue(pendingPayment);
    mocks.updatePayment.mockImplementation(async ({ data }) => ({
      ...pendingPayment,
      status: data.status,
      paidAt: data.paidAt,
    }));
    mocks.findInstallments.mockResolvedValue([
      { id: "payment-1", installmentNumber: 1 },
      { id: "payment-2", installmentNumber: 2 },
    ]);
    mocks.findEnrollment.mockResolvedValue({
      id: "enrollment-1",
      billingInstallments: 12,
    });
    mocks.updateEnrollment.mockResolvedValue({ id: "enrollment-1" });
    mocks.createAuditLog.mockResolvedValue({ id: "audit-1" });
    mocks.queryRaw.mockResolvedValue([{ id: "payment-1" }]);
    mocks.cancelCheckouts.mockResolvedValue(undefined);
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        $queryRaw: mocks.queryRaw,
        payment: {
          findUnique: mocks.txFindPayment,
          update: mocks.updatePayment,
          findMany: mocks.findInstallments,
        },
        enrollment: {
          findFirst: mocks.findEnrollment,
          update: mocks.updateEnrollment,
        },
        auditLog: { create: mocks.createAuditLog },
      })
    );
  });

  it("cancels open provider checkouts and activates a pending enrollment after manual payment", async () => {
    const result = await payPaymentService("payment-1", "admin-1", "gym-1");

    expect(mocks.cancelCheckouts).toHaveBeenCalledWith("payment-1");
    expect(mocks.queryRaw).toHaveBeenCalledOnce();
    expect(mocks.updatePayment).toHaveBeenCalledWith({
      where: { id: "payment-1", gymId: "gym-1" },
      data: {
        status: "PAID",
        paidAt: expect.any(Date),
      },
    });
    expect(mocks.findEnrollment).toHaveBeenCalledWith({
      where: {
        id: "enrollment-1",
        gymId: "gym-1",
        status: "PENDING",
      },
      select: { id: true, billingInstallments: true },
    });
    expect(mocks.updateEnrollment).toHaveBeenCalledWith({
      where: { id: "enrollment-1" },
      data: {
        status: "ACTIVE",
        startDate: expect.any(Date),
        endDate: expect.any(Date),
      },
    });
    expect(mocks.updatePayment).toHaveBeenCalledTimes(3);
    expect(mocks.updatePayment).toHaveBeenNthCalledWith(2, {
      where: { id: "payment-1" },
      data: { dueDate: expect.any(Date) },
    });
    expect(mocks.updatePayment).toHaveBeenNthCalledWith(3, {
      where: { id: "payment-2" },
      data: { dueDate: expect.any(Date) },
    });
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: {
        actorId: "admin-1",
        action: "PAYMENT_MARKED_PAID",
        entityType: "PAYMENT",
        entityId: "payment-1",
        metadata: {
          previousStatus: "PENDING",
          newStatus: "PAID",
          source: "MANUAL",
        },
      },
    });
    expect(result.status).toBe("PAID");
  });

  it("does not settle an invoice if it became paid while checkout cancellation was running", async () => {
    mocks.txFindPayment.mockResolvedValue({
      ...pendingPayment,
      status: "PAID",
    });

    await expect(
      payPaymentService("payment-1", "admin-1", "gym-1")
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(mocks.updatePayment).not.toHaveBeenCalled();
    expect(mocks.createAuditLog).not.toHaveBeenCalled();
  });

  it("rejects refunded invoices instead of changing their state back to paid", async () => {
    mocks.findPayment.mockResolvedValue({
      id: "payment-1",
      status: "REFUNDED",
    });

    await expect(
      payPaymentService("payment-1", "admin-1", "gym-1")
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "PAYMENT_ALREADY_REFUNDED",
    });

    expect(mocks.cancelCheckouts).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("does not update local state when Mercado Pago cannot confirm checkout cancellation", async () => {
    mocks.cancelCheckouts.mockRejectedValue(new Error("provider still processing"));

    await expect(
      payPaymentService("payment-1", "admin-1", "gym-1")
    ).rejects.toThrow("provider still processing");

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.updatePayment).not.toHaveBeenCalled();
  });

  it("rejects missing invoices before touching the provider", async () => {
    mocks.findPayment.mockResolvedValue(null);

    await expect(
      payPaymentService("missing-payment", "admin-1", "gym-1")
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mocks.cancelCheckouts).not.toHaveBeenCalled();
  });
});
