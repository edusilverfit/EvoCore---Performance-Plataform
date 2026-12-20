import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExerciseService } from "./ExerciseService";

const mocks = vi.hoisted(() => ({
  findWorkout: vi.fn(),
  findWorkoutAccess: vi.fn(),
  create: vi.fn(),
  findById: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: { workout: { findUnique: mocks.findWorkout, findFirst: mocks.findWorkoutAccess } },
}));

vi.mock("../repositories/ExerciseRepository", () => ({
  ExerciseRepository: class {
    create = mocks.create;
    findByWorkout = vi.fn();
    findById = mocks.findById;
    update = mocks.update;
    delete = mocks.delete;
  },
}));

describe("ExerciseService", () => {
  const validInput = {
    workoutId: "workout-1",
    exerciseName: " Supino reto ",
    sets: 3,
    repetitions: 12,
    restSeconds: 60,
    exerciseOrder: 0,
    weight: 20,
    executionNotes: "  Controle a descida  ",
    intensity: "  Moderada  ",
    difficulty: "  Intermediária  ",
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findWorkout.mockResolvedValue({ id: "workout-1" });
    mocks.findWorkoutAccess.mockResolvedValue({ id: "workout-1", studentId: "student-1", instructorId: "instructor-1" });
    mocks.create.mockResolvedValue({ id: "exercise-1", exerciseName: "Supino reto" });
    mocks.findById.mockResolvedValue({ id: "exercise-1", workoutId: "workout-1" });
    mocks.update.mockResolvedValue({ id: "exercise-1" });
    mocks.delete.mockResolvedValue({ id: "exercise-1" });
  });

  it("creates an exercise with normalized text and training parameters", async () => {
    await new ExerciseService().create({ ...validInput }, { id: "admin-1", role: "ADMIN" });

    expect(mocks.create).toHaveBeenCalledWith({
      ...validInput,
      exerciseName: "Supino reto",
      executionNotes: "Controle a descida",
      intensity: "Moderada",
      difficulty: "Intermediária",
    });
  });

  it("allows zero seconds of rest while enforcing other minimums", async () => {
    await new ExerciseService().create({ ...validInput, restSeconds: 0 }, { id: "admin-1", role: "ADMIN" });
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ restSeconds: 0 }));
  });

  it("rejects invalid training parameters", async () => {
    await expect(new ExerciseService().create({ ...validInput, sets: 0 }, { id: "admin-1", role: "ADMIN" }))
      .rejects.toMatchObject({ statusCode: 400, code: "INVALID_EXERCISE_PARAMETERS" });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects intensity or difficulty values longer than 80 characters", async () => {
    await expect(new ExerciseService().create({ ...validInput, intensity: "x".repeat(81) }, { id: "admin-1", role: "ADMIN" }))
      .rejects.toMatchObject({ statusCode: 400, code: "INVALID_EXERCISE_PRESCRIPTION" });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects an exercise when the workout does not exist", async () => {
    mocks.findWorkoutAccess.mockResolvedValue(null);
    await expect(new ExerciseService().create({ ...validInput }, { id: "admin-1", role: "ADMIN" }))
      .rejects.toMatchObject({ statusCode: 404, code: "RESOURCE_NOT_FOUND" });
  });

  it("whitelists update fields and trims text", async () => {
    await new ExerciseService().update("exercise-1", {
      exerciseName: "  Remada  ",
      executionNotes: "  Coluna neutra  ",
      workoutId: "another-workout",
    } as never, { id: "admin-1", role: "ADMIN" });

    expect(mocks.update).toHaveBeenCalledWith("exercise-1", {
      exerciseName: "Remada",
      executionNotes: "Coluna neutra",
    }, null);
  });

  it("rejects an empty update", async () => {
    await expect(new ExerciseService().update("exercise-1", {}, { id: "admin-1", role: "ADMIN" }))
      .rejects.toMatchObject({ statusCode: 400, code: "EMPTY_UPDATE" });
  });

  it("returns not found before updating a missing exercise", async () => {
    mocks.findById.mockResolvedValue(null);
    await expect(new ExerciseService().update("missing", { sets: 4 }, { id: "admin-1", role: "ADMIN" }))
      .rejects.toMatchObject({ statusCode: 404, code: "EXERCISE_NOT_FOUND" });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("checks existence before deleting", async () => {
    await new ExerciseService().delete("exercise-1", { id: "admin-1", role: "ADMIN" });
    expect(mocks.delete).toHaveBeenCalledWith("exercise-1", null);
  });
});
