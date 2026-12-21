import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPaymentReconciliationItems } from "./payment-reconciliation.service";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    paymentCheckoutAttempt: { findMany: mocks.findMany },
  },
}));

describe("listPaymentReconciliationItems", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
  });

  it("returns only review-required payment attempts for the requested gym", async () => {
    await listPaymentReconciliationItems("gym-123");

    expect(mocks.findMany).toHaveBeenCalledWith({
      where: {
        providerStatusDetail: {
          in: [
            "chargeback_review_required",
            "partial_refund_review_required",
            "paid_after_local_cancellation",
          ],
        },
        payment: { is: { gymId: "gym-123" } },
      },
      take: 20,
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        providerStatusDetail: true,
        updatedAt: true,
        payment: {
          select: {
            id: true,
            amount: true,
            status: true,
            dueDate: true,
            student: { select: { user: { select: { name: true } } } },
          },
        },
      },
    });
  });

  it("does not return provider credentials, checkout URLs, or raw audit metadata", async () => {
    const updatedAt = new Date("2026-12-21T12:00:00.000Z");
    mocks.findMany.mockResolvedValue([{
      id: "attempt-1",
      providerStatusDetail: "chargeback_review_required",
      updatedAt,
      payment: {
        id: "payment-1",
        amount: "92.50",
        status: "PAID",
        dueDate: new Date("2026-12-20T00:00:00.000Z"),
        student: { user: { name: "Ana Silva" } },
      },
    }]);

    const result = await listPaymentReconciliationItems("gym-123");

    expect(result).toEqual([{
      id: "attempt-1",
      reason: "chargeback_review_required",
      updatedAt,
      payment: {
        id: "payment-1",
        amount: "92.50",
        status: "PAID",
        dueDate: new Date("2026-12-20T00:00:00.000Z"),
        studentName: "Ana Silva",
      },
    }]);
    expect(JSON.stringify(result)).not.toMatch(/access_token|checkoutUrl|externalOrderId|secret/i);
  });
});
