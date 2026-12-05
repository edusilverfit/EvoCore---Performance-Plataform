import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkoutService } from "./WorkoutService";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  findInstructor: vi.fn(),
  createWorkout: vi.fn(),
  createAuditLog: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findUnique: mocks.findStudent },
    instructor: { findUnique: mocks.findInstructor },
    $transaction: mocks.transaction,
  },
}));

vi.mock("../repositories/WorkoutRepository", () => ({
  WorkoutRepository: class {
    create = mocks.createWorkout;
  },
}));

describe("WorkoutService", () => {
  beforeEach(() => {
    mocks.findStudent.mockResolvedValue({ id: "student-1" });
    mocks.findInstructor.mockResolvedValue({ id: "instructor-1" });
    mocks.createWorkout.mockResolvedValue({
      id: "workout-1",
      name: "Força",
      category: "STRENGTH",
    });
    mocks.createAuditLog.mockResolvedValue({ id: "audit-1" });
    mocks.transaction.mockImplementation(async (callback) =>
      callback({ auditLog: { create: mocks.createAuditLog } })
    );
  });

  it("defaults legacy workout requests to strength and records the category", async () => {
    const result = await new WorkoutService().create(
      {
        studentId: "student-1",
        instructorId: "instructor-1",
        name: "Força",
      },
      "actor-1"
    );

    expect(mocks.createWorkout).toHaveBeenCalledWith(
      {
        studentId: "student-1",
        instructorId: "instructor-1",
        name: "Força",
        category: "STRENGTH",
      },
      expect.objectContaining({ auditLog: expect.any(Object) })
    );
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: {
        actorId: "actor-1",
        action: "WORKOUT_CREATED",
        entityType: "WORKOUT",
        entityId: "workout-1",
        metadata: {
          studentId: "student-1",
          instructorId: "instructor-1",
          category: "STRENGTH",
        },
      },
    });
    expect(result.id).toBe("workout-1");
  });

  it("accepts a selected workout category", async () => {
    await new WorkoutService().create(
      {
        studentId: "student-1",
        instructorId: "instructor-1",
        name: "Treino Hyrox",
        category: "HYROX",
      },
      "actor-1"
    );

    expect(mocks.createWorkout).toHaveBeenCalledWith(
      expect.objectContaining({ category: "HYROX" }),
      expect.any(Object)
    );
  });

  it("rejects unsupported workout categories", async () => {
    await expect(
      new WorkoutService().create(
        {
          studentId: "student-1",
          instructorId: "instructor-1",
          name: "Treino inválido",
          category: "SWIMMING",
        },
        "actor-1"
      )
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_WORKOUT_CATEGORY",
    });

    expect(mocks.createWorkout).not.toHaveBeenCalled();
  });
});
