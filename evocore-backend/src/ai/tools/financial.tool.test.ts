import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMonthlyRevenue } from "./financial.tool";

const mocks = vi.hoisted(() => ({
  aggregatePayments: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    payment: { aggregate: mocks.aggregatePayments },
  },
}));

describe("getMonthlyRevenue", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.aggregatePayments.mockResolvedValue({
      _sum: { amount: "1234.56" },
      _count: { _all: 4 },
    });
  });

  it("sums paid payments within the selected month", async () => {
    const result = await getMonthlyRevenue({ month: 11, year: 2026 });

    expect(mocks.aggregatePayments).toHaveBeenCalledWith({
      where: {
        status: "PAID",
        paidAt: {
          gte: new Date(2026, 10, 1),
          lt: new Date(2026, 11, 1),
        },
      },
      _sum: { amount: true },
      _count: { _all: true },
    });
    expect(result).toEqual({
      year: 2026,
      month: 11,
      currency: "BRL",
      totalRevenue: 1234.56,
      paymentsCount: 4,
    });
  });

  it("rejects invalid month values before querying payments", async () => {
    await expect(getMonthlyRevenue({ month: 13 })).rejects.toThrow();
    expect(mocks.aggregatePayments).not.toHaveBeenCalled();
  });
});
