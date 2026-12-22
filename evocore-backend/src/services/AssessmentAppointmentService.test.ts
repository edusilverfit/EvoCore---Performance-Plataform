import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const transaction = {
    $queryRaw: vi.fn(),
    assessmentAppointment: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    notification: {
      createMany: vi.fn(),
    },
  };
  return {
    transaction,
    studentFindFirst: vi.fn(),
    instructorFindFirst: vi.fn(),
    prismaTransaction: vi.fn(),
  };
});

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findFirst: mocks.studentFindFirst },
    instructor: { findFirst: mocks.instructorFindFirst },
    $transaction: mocks.prismaTransaction,
  },
}));

import { AssessmentAppointmentService } from "./AssessmentAppointmentService";

const service = new AssessmentAppointmentService();
const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

function input(overrides: Record<string, unknown> = {}) {
  return {
    studentId: "student-1",
    instructorId: "instructor-1",
    scheduledAt: scheduledAt.toISOString(),
    durationMinutes: 60,
    ...overrides,
  };
}

describe("AssessmentAppointmentService booking conflicts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.studentFindFirst.mockResolvedValue({
      id: "student-1",
      active: true,
      user: { id: "student-user", name: "Student", active: true },
    });
    mocks.instructorFindFirst.mockResolvedValue({
      id: "instructor-1",
      user: { id: "instructor-user", active: true },
    });
    mocks.transaction.assessmentAppointment.findMany.mockResolvedValue([]);
    mocks.transaction.assessmentAppointment.create.mockResolvedValue({ id: "appointment-1" });
    mocks.transaction.notification.createMany.mockResolvedValue({ count: 2 });
    mocks.prismaTransaction.mockImplementation((callback) => callback(mocks.transaction));
  });

  it("rejects overlapping appointments for the same student", async () => {
    mocks.transaction.assessmentAppointment.findMany.mockResolvedValue([{
      id: "existing",
      studentId: "student-1",
      instructorId: "another-instructor",
      scheduledAt: new Date(scheduledAt.getTime() + 30 * 60_000),
      durationMinutes: 60,
    }]);

    await expect(service.create(input(), "admin-user", "gym-1"))
      .rejects.toMatchObject({ statusCode: 409, code: "APPOINTMENT_TIME_CONFLICT" });
    expect(mocks.transaction.assessmentAppointment.create).not.toHaveBeenCalled();
  });

  it("rejects overlapping appointments for the same instructor", async () => {
    mocks.transaction.assessmentAppointment.findMany.mockResolvedValue([{
      id: "existing",
      studentId: "another-student",
      instructorId: "instructor-1",
      scheduledAt: new Date(scheduledAt.getTime() - 15 * 60_000),
      durationMinutes: 30,
    }]);

    await expect(service.create(input(), "admin-user", "gym-1"))
      .rejects.toMatchObject({ statusCode: 409, code: "APPOINTMENT_TIME_CONFLICT" });
    expect(mocks.transaction.assessmentAppointment.create).not.toHaveBeenCalled();
  });

  it("allows appointments that meet exactly at the previous appointment end", async () => {
    mocks.transaction.assessmentAppointment.findMany.mockResolvedValue([{
      id: "existing",
      studentId: "student-1",
      instructorId: "instructor-1",
      scheduledAt: new Date(scheduledAt.getTime() - 60 * 60_000),
      durationMinutes: 60,
    }]);

    await expect(service.create(input(), "admin-user", "gym-1")).resolves.toEqual({ id: "appointment-1" });
    expect(mocks.transaction.assessmentAppointment.create).toHaveBeenCalledOnce();
  });

  it("takes transaction-scoped locks for both resources in deterministic order", async () => {
    await service.create(input(), "admin-user", "gym-1");

    expect(mocks.transaction.$queryRaw).toHaveBeenCalledTimes(2);
    const lockCalls = mocks.transaction.$queryRaw.mock.calls;
    expect(lockCalls.map((call) => call[1])).toEqual([
      "assessment-appointment:instructor:instructor-1",
      "assessment-appointment:student:student-1",
    ]);
  });

  it("rejects durations outside the supported range before opening a transaction", async () => {
    await expect(service.create(input({ durationMinutes: 0 }), "admin-user", "gym-1"))
      .rejects.toMatchObject({ statusCode: 400, code: "INVALID_APPOINTMENT_DURATION" });
    expect(mocks.prismaTransaction).not.toHaveBeenCalled();
  });
});
