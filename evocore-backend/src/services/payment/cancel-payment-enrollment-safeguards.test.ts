import { beforeEach, describe, expect, it, vi } from "vitest";
import { cancelPaymentService } from "./cancel-payment.service";

const mocks = vi.hoisted(() => ({
  paymentFindUnique: vi.fn(),
  txPaymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  enrollmentFindFirst: vi.fn(),
  txEnrollmentFindFirst: vi.fn(),
  queryRaw: vi.fn(),
  transaction: vi.fn(),
  cancelCheckouts: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    payment: { findUnique: mocks.paymentFindUnique },
    enrollment: { findFirst: mocks.enrollmentFindFirst },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./cancel-mercado-pago-checkouts.service", () => ({
  cancelMercadoPagoCheckoutsForPayment: mocks.cancelCheckouts,
}));

describe("cancelPaymentService enrollment safeguards", () => {
  const payment = {
    id: "payment-1",
    status: "PENDING",
    gymId: "gym-1",
    enrollmentId: "enrollment-1",
    installmentNumber: 1,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.paymentFindUnique.mockResolvedValue(payment);
    mocks.txPaymentFindUnique.mockResolvedValue(payment);
    mocks.enrollmentFindFirst.mockResolvedValue(null);
    mocks.txEnrollmentFindFirst.mockResolvedValue(null);
    mocks.queryRaw.mockResolvedValue([{ id: "payment-1" }]);
    mocks.paymentUpdate.mockResolvedValue({
      ...payment,
      status: "CANCELLED",
    });
    mocks.cancelCheckouts.mockResolvedValue(undefined);
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        $queryRaw: mocks.queryRaw,
        payment: {
          findUnique: mocks.txPaymentFindUnique,
          update: mocks.paymentUpdate,
        },
        enrollment: { findFirst: mocks.txEnrollmentFindFirst },
      })
    );
  });

  it("requires cancelling the enrollment instead of only its pending initial charge", async () => {
    mocks.enrollmentFindFirst.mockResolvedValue({ id: "enrollment-1" });

    await expect(
      cancelPaymentService("payment-1", "gym-1")
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "INITIAL_INSTALLMENT_REQUIRES_ENROLLMENT_CANCELLATION",
    });

    expect(mocks.cancelCheckouts).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rechecks enrollment state inside the payment transaction", async () => {
    mocks.txEnrollmentFindFirst.mockResolvedValue({ id: "enrollment-1" });

    await expect(
      cancelPaymentService("payment-1", "gym-1")
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "INITIAL_INSTALLMENT_REQUIRES_ENROLLMENT_CANCELLATION",
    });

    expect(mocks.cancelCheckouts).toHaveBeenCalledWith("payment-1");
    expect(mocks.paymentUpdate).not.toHaveBeenCalled();
  });

  it("allows cancelling an initial payment after its enrollment is no longer pending", async () => {
    const result = await cancelPaymentService("payment-1", "gym-1");

    expect(mocks.enrollmentFindFirst).toHaveBeenCalledWith({
      where: {
        id: "enrollment-1",
        gymId: "gym-1",
        status: "PENDING",
      },
      select: { id: true },
    });
    expect(mocks.cancelCheckouts).toHaveBeenCalledWith("payment-1");
    expect(mocks.paymentUpdate).toHaveBeenCalledWith({
      where: { id: "payment-1", gymId: "gym-1" },
      data: { status: "CANCELLED" },
    });
    expect(result.status).toBe("CANCELLED");
  });

  it("does not query enrollment state for a standalone invoice", async () => {
    mocks.paymentFindUnique.mockResolvedValue({
      id: "payment-2",
      status: "PENDING",
      gymId: "gym-1",
      enrollmentId: null,
      installmentNumber: null,
    });
    mocks.txPaymentFindUnique.mockResolvedValue({
      id: "payment-2",
      status: "PENDING",
      gymId: "gym-1",
      enrollmentId: null,
      installmentNumber: null,
    });

    await cancelPaymentService("payment-2", "gym-1");

    expect(mocks.enrollmentFindFirst).not.toHaveBeenCalled();
    expect(mocks.txEnrollmentFindFirst).not.toHaveBeenCalled();
    expect(mocks.paymentUpdate).toHaveBeenCalledOnce();
  });
});
