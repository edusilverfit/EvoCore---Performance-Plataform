import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkoutSessionService } from "./WorkoutSessionService";

const mocks = vi.hoisted(() => ({
  workoutFindUnique: vi.fn(),
  sessionFindUnique: vi.fn(),
  sessionCreate: vi.fn(),
  sessionUpdateMany: vi.fn(),
  sessionFindMany: vi.fn(),
  studentFindFirst: vi.fn(),
  assertWorkoutAccess: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    workout: { findFirst: mocks.workoutFindUnique },
    workoutSession: {
      findUnique: mocks.sessionFindUnique,
      create: mocks.sessionCreate,
      updateMany: mocks.sessionUpdateMany,
      findMany: mocks.sessionFindMany,
    },
    student: { findFirst: mocks.studentFindFirst },
  },
}));

vi.mock("../authorization/resource-access", () => ({
  assertWorkoutAccess: mocks.assertWorkoutAccess,
}));

const student = { id: "user-1", role: "STUDENT" };
const snapshot = {
  modalityConfig: null,
  exercises: [{
    id: "exercise-1",
    exerciseName: "Supino",
    sets: 2,
    repetitions: 10,
    restSeconds: 60,
    weight: "20",
    executionNotes: null,
    intensity: "Moderada",
    difficulty: "Intermediária",
    exerciseOrder: 1,
    libraryItemId: null,
  }],
};

describe("WorkoutSessionService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.assertWorkoutAccess.mockResolvedValue({ id: "workout-1" });
    mocks.workoutFindUnique.mockResolvedValue({
      id: "workout-1",
      studentId: "student-1",
      modalityConfig: null,
      exercises: [{
        id: "exercise-1",
        exerciseName: "Supino",
        sets: 2,
        repetitions: 10,
        restSeconds: 60,
        weight: 20,
        executionNotes: null,
        intensity: "Moderada",
        difficulty: "Intermediária",
        exerciseOrder: 1,
        libraryItemId: null,
      }],
    });
    mocks.sessionFindUnique.mockResolvedValue({
      id: "session-1",
      workoutId: "workout-1",
      studentId: "student-1",
      workout: { studentId: "student-1" },
      status: "SCHEDULED",
      startedAt: new Date("2026-12-19T10:00:00.000Z"),
      prescriptionSnapshot: snapshot,
    });
    mocks.studentFindFirst.mockResolvedValue({ id: "student-1" });
    mocks.sessionCreate.mockResolvedValue({ id: "session-1", prescriptionSnapshot: snapshot });
    mocks.sessionUpdateMany.mockResolvedValue({ count: 1 });
  });

  it("stores a prescription snapshot including intensity and difficulty", async () => {
    await new WorkoutSessionService().schedule(
      "workout-1",
      "2026-12-20T10:00:00.000Z",
      { id: "instructor-user", role: "INSTRUCTOR" },
    );

    expect(mocks.sessionCreate).toHaveBeenCalledWith({
      data: expect.objectContaining({
        workoutId: "workout-1",
        studentId: "student-1",
        prescriptionSnapshot: expect.objectContaining({
          exercises: [expect.objectContaining({
            id: "exercise-1",
            intensity: "Moderada",
            difficulty: "Intermediária",
          })],
        }),
      }),
    });
  });

  it("hides another student's session", async () => {
    mocks.studentFindFirst.mockResolvedValue(null);

    await expect(new WorkoutSessionService().start("session-1", student))
      .rejects.toMatchObject({ statusCode: 404, code: "RESOURCE_NOT_FOUND" });

    expect(mocks.sessionUpdateMany).not.toHaveBeenCalled();
  });

  it("uses a conditional update to reject concurrent session starts", async () => {
    mocks.sessionFindUnique.mockResolvedValue({
      id: "session-1",
      workoutId: "workout-1",
      studentId: "student-1",
      workout: { studentId: "student-1" },
      status: "SCHEDULED",
      startedAt: null,
    });
    mocks.sessionUpdateMany.mockResolvedValue({ count: 0 });

    await expect(new WorkoutSessionService().start("session-1", student))
      .rejects.toMatchObject({ statusCode: 409, code: "SESSION_STATE_CONFLICT" });

    expect(mocks.sessionUpdateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: "session-1", status: "SCHEDULED", startedAt: null, student: { is: { gymId: null } } }),
      data: { startedAt: expect.any(Date) },
    });
  });

  it("does not complete a session that has not started", async () => {
    mocks.sessionFindUnique.mockResolvedValue({
      id: "session-1",
      workoutId: "workout-1",
      studentId: "student-1",
      workout: { studentId: "student-1" },
      status: "SCHEDULED",
      startedAt: null,
      prescriptionSnapshot: snapshot,
    });

    await expect(new WorkoutSessionService().complete("session-1", {}, student))
      .rejects.toMatchObject({ statusCode: 409, code: "SESSION_NOT_STARTED" });

    expect(mocks.sessionUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects completion when no prescribed set is marked completed", async () => {
    const results = {
      exercises: [{
        exerciseId: "exercise-1",
        exerciseName: "Supino",
        sets: [
          { setNumber: 1, repsCompleted: 10, loadKg: 20, completed: false },
          { setNumber: 2, repsCompleted: 10, loadKg: 20, completed: false },
        ],
      }],
    };

    await expect(new WorkoutSessionService().complete("session-1", results, student))
      .rejects.toMatchObject({ statusCode: 400, code: "INVALID_SESSION_RESULTS" });

    expect(mocks.sessionUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects a concurrent or repeated completion", async () => {
    const results = {
      exercises: [{
        exerciseId: "exercise-1",
        exerciseName: "Supino",
        sets: [
          { setNumber: 1, repsCompleted: 10, loadKg: 20, completed: true },
          { setNumber: 2, repsCompleted: 0, loadKg: 20, completed: false },
        ],
      }],
    };
    mocks.sessionUpdateMany.mockResolvedValue({ count: 0 });

    await expect(new WorkoutSessionService().complete("session-1", results, student))
      .rejects.toMatchObject({ statusCode: 409, code: "SESSION_STATE_CONFLICT" });

    expect(mocks.sessionUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: "session-1", status: "SCHEDULED", startedAt: { not: null }, student: { is: { gymId: null } } }),
      data: expect.objectContaining({ status: "COMPLETED" }),
    }));
  });
});
