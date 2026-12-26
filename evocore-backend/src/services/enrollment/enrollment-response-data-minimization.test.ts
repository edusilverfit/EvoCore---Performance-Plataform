import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEnrollmentService } from "./create.enrollment.service";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  queryRaw: vi.fn(),
  studentFindUnique: vi.fn(),
  planFindUnique: vi.fn(),
  enrollmentFindFirst: vi.fn(),
  enrollmentCreate: vi.fn(),
  ensureRecurringInstallments: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

vi.mock("../payment/recurring-payment.service", () => ({
  ensureRecurringInstallments: mocks.ensureRecurringInstallments,
}));

describe("createEnrollmentService response data minimization", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.queryRaw.mockResolvedValue([{ locked: 1 }]);
    mocks.studentFindUnique.mockResolvedValue({
      id: "student-1",
      active: true,
    });
    mocks.planFindUnique.mockResolvedValue({
      id: "plan-1",
      active: true,
      price: 199.9,
      durationMonths: 6,
    });
    mocks.enrollmentFindFirst.mockResolvedValue(null);
    mocks.enrollmentCreate.mockImplementation(async ({ data }) => ({
      ...data,
      id: "enrollment-1",
    }));
    mocks.ensureRecurringInstallments.mockResolvedValue({ count: 6 });

    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        $queryRaw: mocks.queryRaw,
        student: { findUnique: mocks.studentFindUnique },
        membershipPlan: { findUnique: mocks.planFindUnique },
        enrollment: {
          findFirst: mocks.enrollmentFindFirst,
          create: mocks.enrollmentCreate,
        },
      })
    );
  });

  it("does not serialize password or QR-token hashes in the created enrollment", async () => {
    await createEnrollmentService(
      { studentId: "student-1", planId: "plan-1" },
      "gym-1"
    );

    expect(mocks.enrollmentCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        include: {
          student: {
            select: expect.objectContaining({
              id: true,
              user: {
                select: expect.objectContaining({
                  id: true,
                  name: true,
                  email: true,
                  role: true,
                }),
              },
            }),
          },
          plan: true,
        },
      })
    );

    const projection = mocks.enrollmentCreate.mock.calls[0][0].include.student.select;
    expect(projection).not.toHaveProperty("qrCodeTokenHash");
    expect(projection.user.select).not.toHaveProperty("password");
    expect(mocks.ensureRecurringInstallments).toHaveBeenCalledOnce();
  });
});
