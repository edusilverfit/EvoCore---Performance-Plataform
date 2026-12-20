import { beforeEach, describe, expect, it, vi } from "vitest";
import { WorkoutService } from "./WorkoutService";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  findWorkout: vi.fn(),
  findInstructor: vi.fn(),
  createWorkout: vi.fn(),
  findAllWorkout: vi.fn(),
  findByIdWorkout: vi.fn(),
  deleteWorkout: vi.fn(),
  createAuditLog: vi.fn(),
  transaction: vi.fn(),
  countWorkoutSessions: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findFirst: mocks.findStudent },
    instructor: { findFirst: mocks.findInstructor },
    workout: { findFirst: mocks.findWorkout },
    workoutSession: { count: mocks.countWorkoutSessions },
    $transaction: mocks.transaction,
  },
}));

vi.mock("../repositories/WorkoutRepository", () => ({
  WorkoutRepository: class {
    create = mocks.createWorkout;
    findAll = mocks.findAllWorkout;
    findById = mocks.findByIdWorkout;
    delete = mocks.deleteWorkout;
  },
}));

describe("WorkoutService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findStudent.mockResolvedValue({ id: "student-1", active: true, user: { active: true } });
    mocks.findInstructor.mockResolvedValue({ id: "instructor-1", user: { active: true } });

    mocks.createWorkout.mockResolvedValue({
      id: "workout-1",
      name: "Força",
      category: "STRENGTH",
    });

    mocks.findWorkout.mockResolvedValue({ id: "workout-1", studentId: "student-1", instructorId: "instructor-1" });
    mocks.findAllWorkout.mockResolvedValue([]);
    mocks.findByIdWorkout.mockResolvedValue({ id: "workout-1" });
    mocks.deleteWorkout.mockResolvedValue({ id: "workout-1" });
    mocks.countWorkoutSessions.mockResolvedValue(0);

    mocks.createAuditLog.mockResolvedValue({ id: "audit-1" });

    mocks.transaction.mockImplementation(async (callback) =>
      callback({ auditLog: { create: mocks.createAuditLog } })
    );
  });

  const validData = {
    studentId: "student-1",
    instructorId: "instructor-1",
    name: "Treino de força",
  };

  it("defaults legacy workout requests to strength and records the category", async () => {
    const result = await new WorkoutService().create(
      validData,
      "actor-1",
      "ADMIN"
    );

    expect(mocks.createWorkout).toHaveBeenCalledWith(
      {
        ...validData,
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

  it.each(["STRENGTH", "RUNNING", "CROSSFIT", "FUNCTIONAL", "HYROX"])(
    "accepts the workout category %s",
    async (category) => {
      await new WorkoutService().create(
        {
          ...validData,
          category,
          ...(category === "CROSSFIT" ? { modalityConfig: { format: "AMRAP", durationMinutes: 20 } } : {}),
          ...(category === "FUNCTIONAL" ? { modalityConfig: { format: "CIRCUIT", rounds: 3, workSeconds: 40, restSeconds: 20, stations: [{ name: "Agachamento" }] } } : {}),
          ...(category === "HYROX" ? { modalityConfig: { format: "HYROX", stations: [{ name: "SkiErg", distanceMeters: 1000 }] } } : {}),
        },
        "actor-1", "ADMIN"
      );

      expect(mocks.createWorkout).toHaveBeenCalledWith(
        expect.objectContaining({ category }),
        expect.any(Object)
      );
    }
  );

  it("rejects unsupported workout categories", async () => {
    await expect(
      new WorkoutService().create(
        {
          ...validData,
          category: "SWIMMING",
        },
        "actor-1", "ADMIN"
      )
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_WORKOUT_CATEGORY",
    });

    expect(mocks.createWorkout).not.toHaveBeenCalled();
  });

  it("rejects an empty workout name", async () => {
    await expect(
      new WorkoutService().create(
        {
          ...validData,
          name: "   ",
        },
        "actor-1", "ADMIN"
      )
    ).rejects.toThrow("Nome do treino é obrigatório");
  });

  it("rejects a missing workout name", async () => {
    await expect(
      new WorkoutService().create(
        {
          ...validData,
          name: undefined as unknown as string,
        },
        "actor-1", "ADMIN"
      )
    ).rejects.toThrow("Nome do treino é obrigatório");
  });

  it("rejects a missing student ID", async () => {
    await expect(
      new WorkoutService().create(
        {
          ...validData,
          studentId: "",
        },
        "actor-1", "ADMIN"
      )
    ).rejects.toThrow("Aluno obrigatório");
  });

  it("rejects a missing instructor ID", async () => {
    await expect(
      new WorkoutService().create(
        {
          ...validData,
          instructorId: "",
        },
        "actor-1", "ADMIN"
      )
    ).rejects.toThrow("Instrutor obrigatório");
  });

  it("rejects when the student does not exist", async () => {
    mocks.findStudent.mockResolvedValue(null);

    await expect(
      new WorkoutService().create(validData, "actor-1", "ADMIN")
    ).rejects.toThrow("Aluno não encontrado");

    expect(mocks.findInstructor).not.toHaveBeenCalled();
  });

  it("rejects when the instructor does not exist", async () => {
    mocks.findInstructor.mockResolvedValue(null);

    await expect(
      new WorkoutService().create(validData, "actor-1", "ADMIN")
    ).rejects.toThrow("Instrutor não encontrado");

    expect(mocks.createWorkout).not.toHaveBeenCalled();
  });

  it("returns all workouts", async () => {
    const workouts = [
      { id: "workout-1", name: "Força" },
      { id: "workout-2", name: "Corrida" },
    ];

    mocks.findAllWorkout.mockResolvedValue(workouts);

    const result = await new WorkoutService().findAll("admin-1", "ADMIN");

    expect(result).toEqual(workouts);
    expect(mocks.findAllWorkout).toHaveBeenCalledTimes(1);
  });

  it("returns a workout by ID", async () => {
    const workout = { id: "workout-1", name: "Força" };

    mocks.findByIdWorkout.mockResolvedValue(workout);

    const result = await new WorkoutService().findById("workout-1", { id: "admin-1", role: "ADMIN" });

    expect(result).toEqual(workout);
    expect(mocks.findByIdWorkout).toHaveBeenCalledWith("workout-1", null);
  });

  it("preserves workouts that have session history", async () => {
    mocks.countWorkoutSessions.mockResolvedValue(2);

    await expect(new WorkoutService().delete("workout-1", { id: "admin-1", role: "ADMIN" }))
      .rejects.toMatchObject({ statusCode: 409, code: "WORKOUT_HAS_SESSION_HISTORY" });

    expect(mocks.deleteWorkout).not.toHaveBeenCalled();
  });

  it("deletes a workout by ID when no sessions exist", async () => {
    const result = await new WorkoutService().delete("workout-1", { id: "admin-1", role: "ADMIN" });

    expect(mocks.deleteWorkout).toHaveBeenCalledWith("workout-1", null);
    expect(result).toEqual({ id: "workout-1" });
  });
});