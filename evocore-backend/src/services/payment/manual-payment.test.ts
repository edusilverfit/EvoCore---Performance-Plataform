import { describe, expect, it, vi } from "vitest";
import { payPaymentService } from "./pay-payment.service";

const mocks = vi.hoisted(() => ({
  findPayment: vi.fn(),
  updatePayment: vi.fn(),
  findEnrollment: vi.fn(),
  updateEnrollment: vi.fn(),
  findInstallments: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    $transaction: (callback: (tx: unknown) => unknown) => callback({
      payment: {
        findUnique: mocks.findPayment,
        update: mocks.updatePayment,
        findMany: mocks.findInstallments,
      },
      enrollment: { findFirst: mocks.findEnrollment, update: mocks.updateEnrollment },
      auditLog: { create: mocks.audit },
    }),
  },
}));

describe("manual payment confirmation", () => {
  it("activates a pending enrollment when its first installment is confirmed", async () => {
    const paidAt = new Date("2026-12-21T12:00:00Z");
    mocks.findPayment.mockResolvedValue({ id: "p1", status: "PENDING", enrollmentId: "e1", installmentNumber: 1 });
    mocks.updatePayment.mockResolvedValue({ id: "p1", status: "PAID", paidAt });
    mocks.findEnrollment.mockResolvedValue({ id: "e1", billingInstallments: 3 });
    mocks.findInstallments.mockResolvedValue([{ id: "p1", installmentNumber: 1 }, { id: "p2", installmentNumber: 2 }]);
    await payPaymentService("p1", "admin", "gym");
    expect(mocks.updateEnrollment).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "e1" },
      data: expect.objectContaining({ status: "ACTIVE", startDate: paidAt }),
    }));
    expect(mocks.updatePayment).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "p2" } }));
  });
});
