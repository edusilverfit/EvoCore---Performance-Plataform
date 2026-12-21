import { beforeEach, describe, expect, it, vi } from "vitest";
import { createPaymentService } from "./create-payment.service";
import { payPaymentService } from "./pay-payment.service";
import { cancelPaymentService } from "./cancel-payment.service";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  createPayment: vi.fn(),
  findPayment: vi.fn(),
  updatePayment: vi.fn(),
  createAuditLog: vi.fn(),
  transaction: vi.fn(),
  findCheckoutAttempts: vi.fn(),
  findEnrollment: vi.fn(),
  updateEnrollment: vi.fn(),
  findInstallments: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    student: { findUnique: mocks.findStudent },
    payment: {
      create: mocks.createPayment,
      findUnique: mocks.findPayment,
      update: mocks.updatePayment,
    },
    paymentCheckoutAttempt: {
      findMany: mocks.findCheckoutAttempts,
    },
    $transaction: mocks.transaction,
  },
}));

describe("payment services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findStudent.mockResolvedValue({ id: "student-1" });
    mocks.createPayment.mockResolvedValue({ id: "payment-1" });
    mocks.findPayment.mockResolvedValue({
      id: "payment-1",
      status: "PENDING",
      enrollmentId: null,
      installmentNumber: null,
    });
    mocks.updatePayment.mockResolvedValue({
      id: "payment-1",
      status: "PAID",
    });
    mocks.createAuditLog.mockResolvedValue({ id: "audit-1" });
    mocks.findCheckoutAttempts.mockResolvedValue([]);
    mocks.findEnrollment.mockResolvedValue(null);
    mocks.updateEnrollment.mockResolvedValue({});
    mocks.findInstallments.mockResolvedValue([]);
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        $queryRaw: vi.fn().mockResolvedValue([{ id: "payment-1" }]),
        payment: {
          findUnique: mocks.findPayment,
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

  it("creates a pending payment for an existing student", async () => {
    const dueDate = "2026-12-10T00:00:00.000Z";
    await createPaymentService({ studentId: "student-1", amount: 150, dueDate });
    expect(mocks.createPayment).toHaveBeenCalledWith({
      data: {
        studentId: "student-1",
        enrollmentId: undefined,
        gymId: null,
        amount: 150,
        dueDate: new Date(dueDate),
        status: "PENDING",
      },
      include: { student: { include: { user: true } } },
    });
  });

  it("rejects payments for unknown students", async () => {
    mocks.findStudent.mockResolvedValue(null);
    await expect(createPaymentService({
      studentId: "missing-student",
      amount: 150,
      dueDate: "2026-12-10",
    })).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.createPayment).not.toHaveBeenCalled();
  });

  it("marks a pending payment as paid and records the manual settlement", async () => {
    await payPaymentService("payment-1", "actor-1");
    expect(mocks.findCheckoutAttempts).toHaveBeenCalledWith({
      where: { paymentId: "payment-1", provider: "MERCADO_PAGO" },
      orderBy: { createdAt: "asc" },
    });
    expect(mocks.updatePayment).toHaveBeenCalledWith({
      where: { id: "payment-1", gymId: null },
      data: { status: "PAID", paidAt: expect.any(Date) },
    });
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: {
        actorId: "actor-1",
        action: "PAYMENT_MARKED_PAID",
        entityType: "PAYMENT",
        entityId: "payment-1",
        metadata: {
          previousStatus: "PENDING",
          newStatus: "PAID",
          enrollmentActivated: false,
        },
      },
    });
  });

  it("activates a pending enrollment when its first installment is manually settled", async () => {
    mocks.findPayment.mockResolvedValue({
      id: "payment-1",
      status: "PENDING",
      enrollmentId: "enrollment-1",
      installmentNumber: 1,
    });
    mocks.findEnrollment.mockResolvedValue({
      id: "enrollment-1",
      billingInstallments: 3,
    });
    mocks.findInstallments.mockResolvedValue([
      { id: "payment-1", installmentNumber: 1 },
      { id: "payment-2", installmentNumber: 2 },
      { id: "payment-3", installmentNumber: 3 },
    ]);

    await payPaymentService("payment-1", "actor-1");

    expect(mocks.updateEnrollment).toHaveBeenCalledWith({
      where: { id: "enrollment-1" },
      data: {
        status: "ACTIVE",
        startDate: expect.any(Date),
        endDate: expect.any(Date),
      },
    });
    expect(mocks.findInstallments).toHaveBeenCalledWith({
      where: { enrollmentId: "enrollment-1" },
      select: { id: true, installmentNumber: true },
    });
    expect(mocks.updatePayment).toHaveBeenCalledTimes(4);
    expect(mocks.createAuditLog).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        metadata: expect.objectContaining({ enrollmentActivated: true }),
      }),
    }));
  });

  it.each(["CANCELLED", "REFUNDED", "PAID"])(
    "does not allow manual settlement of a %s payment",
    async (status) => {
      mocks.findPayment.mockResolvedValue({
        id: "payment-1",
        status,
        enrollmentId: null,
        installmentNumber: null,
      });

      await expect(payPaymentService("payment-1", "actor-1"))
        .rejects.toMatchObject({ statusCode: 409 });
      expect(mocks.updatePayment).not.toHaveBeenCalled();
      expect(mocks.createAuditLog).not.toHaveBeenCalled();
    }
  );

  it("cancels a payment using the schema's status field", async () => {
    await cancelPaymentService("payment-1");
    expect(mocks.updatePayment).toHaveBeenCalledWith({
      where: { id: "payment-1", gymId: null },
      data: { status: "CANCELLED" },
    });
  });
});
