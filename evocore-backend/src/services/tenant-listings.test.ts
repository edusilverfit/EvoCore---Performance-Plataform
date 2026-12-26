import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  paymentFindMany: vi.fn(),
  paymentUpdateMany: vi.fn(),
  enrollmentFindMany: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    payment: {
      findMany: mocks.paymentFindMany,
      updateMany: mocks.paymentUpdateMany,
    },
    enrollment: {
      findMany: mocks.enrollmentFindMany,
    },
  },
}));

import { listPaymentsService } from "./payment/list-payments.service";
import { listPendingPaymentsService } from "./payment/list-pending-payments.service";
import { listOverduePaymentsService } from "./payment/list-overdue-payment.service";
import { listEnrollmentsService } from "./enrollment/list-enrollment.service";

describe("tenant-scoped listings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.paymentFindMany.mockResolvedValue([]);
    mocks.paymentUpdateMany.mockResolvedValue({ count: 0 });
    mocks.enrollmentFindMany.mockResolvedValue([]);
  });

  it("limits payment listings and overdue transitions to the active gym", async () => {
    await listPaymentsService("gym-a");

    expect(mocks.paymentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { gymId: "gym-a" } })
    );
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ gymId: "gym-a", status: "PENDING" }),
      })
    );
  });

  it("limits pending payments to the active gym", async () => {
    await listPendingPaymentsService("gym-b");

    expect(mocks.paymentFindMany).toHaveBeenCalledWith({
      where: { gymId: "gym-b", status: "PENDING" },
      include: { student: { include: { user: true } } },
    });
  });

  it("limits overdue payment listings and transitions to the active gym", async () => {
    await listOverduePaymentsService("gym-c");

    expect(mocks.paymentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { gymId: "gym-c", status: "OVERDUE" } })
    );
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ gymId: "gym-c", status: "PENDING" }),
      })
    );
  });

  it("keeps legacy records isolated when no gym context exists", async () => {
    await listPaymentsService(null);
    await listEnrollmentsService(null);

    expect(mocks.paymentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { gymId: null } })
    );
    expect(mocks.paymentUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ gymId: null }),
      })
    );
    expect(mocks.enrollmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { gymId: null } })
    );
  });

  it("limits enrollment listings to the active gym", async () => {
    await listEnrollmentsService("gym-d");

    expect(mocks.enrollmentFindMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { gymId: "gym-d" },
        include: expect.objectContaining({
          student: {
            select: expect.objectContaining({
              id: true,
              user: {
                select: expect.objectContaining({
                  id: true,
                  name: true,
                  email: true,
                }),
              },
            }),
          },
        }),
      })
    );

    const enrollmentQuery = mocks.enrollmentFindMany.mock.calls[0][0];
    expect(enrollmentQuery.include.student.select).not.toHaveProperty(
      "qrCodeTokenHash"
    );
    expect(enrollmentQuery.include.student.select.user.select).not.toHaveProperty(
      "password"
    );
  });
});