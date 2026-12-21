import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPaymentsService } from "./list-payments.service";
import { listPendingPaymentsService } from "./list-pending-payments.service";
import { listOverduePaymentsService } from "./list-overdue-payment.service";

const mocks = vi.hoisted(() => ({
  paymentFindMany: vi.fn(),
  updateOverduePayments: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    payment: {
      findMany: mocks.paymentFindMany,
    },
  },
}));

vi.mock("./update-overdue-payments.service", () => ({
  updateOverduePaymentsService: mocks.updateOverduePayments,
}));

const studentProjection = {
  id: true,
  user: {
    select: {
      id: true,
      name: true,
      email: true,
    },
  },
};

describe("payment response data minimization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.paymentFindMany.mockResolvedValue([]);
  });

  it("lists payments without selecting password hashes or student QR token hashes", async () => {
    await listPaymentsService("gym-a");

    expect(mocks.updateOverduePayments).toHaveBeenCalledWith("gym-a");
    expect(mocks.paymentFindMany).toHaveBeenCalledWith({
      where: { gymId: "gym-a" },
      include: {
        student: { select: studentProjection },
        enrollment: true,
      },
      orderBy: { createdAt: "desc" },
    });
  });

  it("lists pending payments with only the student identity fields required by the UI", async () => {
    await listPendingPaymentsService("gym-a");

    expect(mocks.paymentFindMany).toHaveBeenCalledWith({
      where: { gymId: "gym-a", status: "PENDING" },
      include: {
        student: { select: studentProjection },
      },
    });
  });

  it("lists overdue payments without selecting credential material", async () => {
    await listOverduePaymentsService("gym-a");

    expect(mocks.updateOverduePayments).toHaveBeenCalledWith("gym-a");
    expect(mocks.paymentFindMany).toHaveBeenCalledWith({
      where: { gymId: "gym-a", status: "OVERDUE" },
      include: {
        student: { select: studentProjection },
      },
    });
  });
});
