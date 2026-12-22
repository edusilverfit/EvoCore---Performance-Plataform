import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExercisePerformanceService } from "./ExercisePerformanceService";

const mocks = vi.hoisted(() => ({
  findExercise: vi.fn(),
  findWorkout: vi.fn(),
  create: vi.fn(),
  findMany: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    exercise: { findFirst: mocks.findExercise },
    workout: { findFirst: mocks.findWorkout },
    exercisePerformance: {
      create: mocks.create,
      findMany: mocks.findMany,
    },
  },
}));

describe("ExercisePerformanceService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findExercise.mockResolvedValue({
      id: "exercise-1",
      workoutId: "workout-1",
      workout: { studentId: "student-1" },
    });
    mocks.findWorkout.mockResolvedValue({ id: "workout-1", studentId: "student-1", instructorId: "instructor-1" });
    mocks.create.mockResolvedValue({ id: "performance-1" });
    mocks.findMany.mockResolvedValue([]);
  });

  it("records progress using the student linked to the workout", async () => {
    await new ExercisePerformanceService().record("exercise-1", {
      setsCompleted: 4,
      repetitionsCompleted: 10,
      weight: 32.5,
      perceivedExertion: 8,
      notes: "  Boa execução  ",
    }, { id: "admin-1", role: "ADMIN" });

    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        exerciseId: "exercise-1",
        studentId: "student-1",
        setsCompleted: 4,
        repetitionsCompleted: 10,
        weight: 32.5,
        perceivedExertion: 8,
        notes: "Boa execução",
      },
    });
  });

  it("rejects records for missing exercises", async () => {
    mocks.findExercise.mockResolvedValue(null);
    await expect(new ExercisePerformanceService().record("missing", {
      setsCompleted: 3,
      repetitionsCompleted: 10,
    }, { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({ statusCode: 404, code: "EXERCISE_NOT_FOUND" });
  });

  it("validates completed sets and repetitions", async () => {
    await expect(new ExercisePerformanceService().record("exercise-1", {
      setsCompleted: 0,
      repetitionsCompleted: 10,
    }, { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PERFORMANCE" });
  });

  it("validates perceived exertion range", async () => {
    await expect(new ExercisePerformanceService().record("exercise-1", {
      setsCompleted: 3,
      repetitionsCompleted: 10,
      perceivedExertion: 11,
    }, { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PERCEIVED_EXERTION" });
  });

  it("rejects non-finite perceived exertion values", async () => {
    await expect(new ExercisePerformanceService().record("exercise-1", {
      setsCompleted: 3,
      repetitionsCompleted: 10,
      perceivedExertion: Number.NaN,
    }, { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({ statusCode: 400, code: "INVALID_PERCEIVED_EXERTION" });
  });

  it("returns the most recent performance records", async () => {
    await new ExercisePerformanceService().list("exercise-1", { id: "admin-1", role: "ADMIN" });
    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { exerciseId: "exercise-1", studentId: "student-1" },
      orderBy: { performedAt: "desc" },
      take: 30,
    });
  });
});
