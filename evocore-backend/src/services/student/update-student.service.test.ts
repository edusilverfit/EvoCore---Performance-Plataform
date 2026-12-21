import { beforeEach, describe, expect, it, vi } from "vitest";
import { updateStudentService } from "./update-student.service";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  updateStudent: vi.fn(),
  updateUser: vi.fn(),
  findUpdatedStudent: vi.fn(),
  createAuditLog: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,
  },
}));

describe("updateStudentService", () => {
  beforeEach(() => {
    mocks.findStudent.mockResolvedValue({
      id: "student-1",
      userId: "user-1",
    });
    mocks.updateStudent.mockResolvedValue({});
    mocks.updateUser.mockResolvedValue({});
    mocks.findUpdatedStudent.mockResolvedValue({
      id: "student-1",
      phone: "555-0102",
    });
    mocks.createAuditLog.mockResolvedValue({ id: "audit-1" });
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        student: {
          findUnique: mocks.findStudent,
          update: mocks.updateStudent,
          findUniqueOrThrow: mocks.findUpdatedStudent,
        },
        user: { update: mocks.updateUser },
        auditLog: { create: mocks.createAuditLog },
      })
    );
  });

  it("updates the student and writes a field-only audit entry atomically", async () => {
    await updateStudentService({
      id: "student-1",
      actorId: "actor-1",
      phone: "555-0102",
      active: false,
    });

    expect(mocks.updateStudent).toHaveBeenCalledWith({
      where: { id: "student-1", gymId: null },
      data: {
        phone: "555-0102",
        address: undefined,
        active: false,
      },
    });
    expect(mocks.findUpdatedStudent).toHaveBeenCalledWith({
      where: { id: "student-1", gymId: null },
      select: {
        id: true,
        userId: true,
        phone: true,
        birthDate: true,
        address: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        gymId: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        },
      },
    });
    expect(mocks.updateUser).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { active: false },
    });
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: {
        actorId: "actor-1",
        action: "STUDENT_UPDATED",
        entityType: "STUDENT",
        entityId: "student-1",
        metadata: { changedFields: ["phone", "active"] },
      },
    });
  });

  it("does not create an audit entry when the student does not exist", async () => {
    mocks.findStudent.mockResolvedValue(null);

    await expect(
      updateStudentService({
        id: "missing-student",
        actorId: "actor-1",
        phone: "555-0102",
      })
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mocks.updateStudent).not.toHaveBeenCalled();
    expect(mocks.createAuditLog).not.toHaveBeenCalled();
  });
});
