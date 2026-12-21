import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";
import { assertWorkoutAccess, type AuthenticatedActor } from "../authorization/resource-access";

export interface ExercisePerformanceInput {
  setsCompleted: number;
  repetitionsCompleted: number;
  weight?: number | null;
  perceivedExertion?: number | null;
  notes?: string | null;
}

export class ExercisePerformanceService {
  async record(
    exerciseId: string,
    data: ExercisePerformanceInput,
    actor: AuthenticatedActor
  ) {
    const exercise = await prisma.exercise.findFirst({
      where: {
        id: exerciseId,
        workout: {
          is: {
            student: {
              is: {
                gymId: actor.gymId ?? null,
                ...(actor.role === "STUDENT" ? { userId: actor.id } : {}),
              },
            },
            instructor: { is: { gymId: actor.gymId ?? null } },
          },
        },
      },
      select: {
        id: true,
        workoutId: true,
        workout: { select: { studentId: true } },
      },
    });
    if (!exercise) {
      throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    }

    await assertWorkoutAccess(actor, exercise.workoutId);

    if (!Number.isInteger(data?.setsCompleted) || data.setsCompleted < 1 || data.setsCompleted > 30) {
      throw new AppError("Informe uma quantidade válida de séries concluídas.", 400, "INVALID_PERFORMANCE");
    }
    if (!Number.isInteger(data?.repetitionsCompleted) || data.repetitionsCompleted < 1 || data.repetitionsCompleted > 100) {
      throw new AppError("Informe uma quantidade válida de repetições concluídas.", 400, "INVALID_PERFORMANCE");
    }
    if (data.weight !== undefined && data.weight !== null &&
        (typeof data.weight !== "number" || !Number.isFinite(data.weight) || data.weight < 0 || data.weight > 1000)) {
      throw new AppError("A carga deve estar entre 0 e 1000 kg.", 400, "INVALID_PERFORMANCE_WEIGHT");
    }
    if (data.perceivedExertion !== undefined && data.perceivedExertion !== null &&
        (typeof data.perceivedExertion !== "number" || !Number.isFinite(data.perceivedExertion) || data.perceivedExertion < 1 || data.perceivedExertion > 10)) {
      throw new AppError("A percepção de esforço deve estar entre 1 e 10.", 400, "INVALID_PERCEIVED_EXERTION");
    }
    if (data.notes !== undefined && data.notes !== null &&
        (typeof data.notes !== "string" || data.notes.length > 1000)) {
      throw new AppError("As observações devem ter até 1000 caracteres.", 400, "INVALID_PERFORMANCE_NOTES");
    }

    return prisma.exercisePerformance.create({
      data: {
        exerciseId,
        studentId: exercise.workout.studentId,
        setsCompleted: data.setsCompleted,
        repetitionsCompleted: data.repetitionsCompleted,
        weight: data.weight ?? null,
        perceivedExertion: data.perceivedExertion ?? null,
        notes: data.notes?.trim() || null,
      },
    });
  }

  async list(exerciseId: string, actor: AuthenticatedActor) {
    const exercise = await prisma.exercise.findFirst({
      where: {
        id: exerciseId,
        workout: {
          is: {
            student: {
              is: {
                gymId: actor.gymId ?? null,
                ...(actor.role === "STUDENT" ? { userId: actor.id } : {}),
              },
            },
            instructor: { is: { gymId: actor.gymId ?? null } },
          },
        },
      },
      select: { id: true, workoutId: true, studentId: true, workout: { select: { studentId: true } } },
    });
    if (!exercise) {
      throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    }

    await assertWorkoutAccess(actor, exercise.workoutId);

    return prisma.exercisePerformance.findMany({
      where: { exerciseId, studentId: exercise.workout.studentId },
      orderBy: { performedAt: "desc" },
      take: 30,
    });
  }
}
