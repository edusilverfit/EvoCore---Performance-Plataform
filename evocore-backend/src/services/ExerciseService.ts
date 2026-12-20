import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";
import { ExerciseRepository } from "../repositories/ExerciseRepository";
import { assertWorkoutAccess, type AuthenticatedActor } from "../authorization/resource-access";

export interface ExerciseInput {
  workoutId: string;
  exerciseName: string;
  sets: number;
  repetitions: number;
  restSeconds: number;
  exerciseOrder: number;
  weight?: number | null;
  executionNotes?: string | null;
  intensity?: string | null;
  difficulty?: string | null;
  libraryItemId?: string | null;
}

const numericFields = ["sets", "repetitions", "restSeconds", "exerciseOrder"] as const;

function validateExercise(data: Partial<ExerciseInput>, requireAll = false) {
  if (requireAll && (!data.exerciseName || !data.exerciseName.trim())) {
    throw new AppError("Nome do exercício é obrigatório.", 400, "VALIDATION_ERROR");
  }

  if (data.exerciseName !== undefined) {
    if (typeof data.exerciseName !== "string" || !data.exerciseName.trim() || data.exerciseName.length > 120) {
      throw new AppError("Nome do exercício é obrigatório.", 400, "VALIDATION_ERROR");
    }
    data.exerciseName = data.exerciseName.trim();
  }

  for (const field of numericFields) {
    const value = data[field];
    if (value === undefined && !requireAll) continue;
    const minimum = field === "exerciseOrder" || field === "restSeconds" ? 0 : 1;
    const maximum = field === "sets" ? 30 : field === "repetitions" ? 100 : field === "restSeconds" ? 900 : 999;
    if (!Number.isInteger(value) || Number(value) < minimum || Number(value) > maximum) {
      throw new AppError("Séries, repetições e descanso devem ser valores inteiros válidos.", 400, "INVALID_EXERCISE_PARAMETERS");
    }
  }

  if (data.weight !== undefined && data.weight !== null &&
      (typeof data.weight !== "number" || !Number.isFinite(data.weight) || data.weight < 0)) {
    throw new AppError("A carga deve ser um número igual ou maior que zero.", 400, "INVALID_EXERCISE_WEIGHT");
  }

  for (const field of ["intensity", "difficulty"] as const) {
    const value = data[field];
    if (value !== undefined && value !== null && (typeof value !== "string" || value.trim().length > 80)) {
      throw new AppError("Intensidade e dificuldade devem ter até 80 caracteres.", 400, "INVALID_EXERCISE_PRESCRIPTION");
    }
    if (typeof value === "string") data[field] = value.trim() || null;
  }

  if (data.executionNotes !== undefined && data.executionNotes !== null &&
      (typeof data.executionNotes !== "string" || data.executionNotes.length > 1000)) {
    throw new AppError("As orientações devem ter no máximo 1000 caracteres.", 400, "INVALID_EXERCISE_NOTES");
  }
}

export class ExerciseService {
  private repository = new ExerciseRepository();

  async create(data: ExerciseInput, actor: AuthenticatedActor) {
    if (!data?.workoutId || typeof data.workoutId !== "string") {
      throw new AppError("Treino obrigatório.", 400, "VALIDATION_ERROR");
    }

    await assertWorkoutAccess(actor, data.workoutId);
    validateExercise(data, true);

    if (data.libraryItemId) {
      const libraryItem = await prisma.exerciseLibraryItem.findUnique({
        where: { id: data.libraryItemId },
        select: { id: true, active: true },
      });
      if (!libraryItem || !libraryItem.active) {
        throw new AppError("Exercício não encontrado na biblioteca.", 404, "LIBRARY_EXERCISE_NOT_FOUND");
      }
    }

    return this.repository.create({
      ...data,
      exerciseName: data.exerciseName.trim(),
      executionNotes: data.executionNotes?.trim() || null,
    });
  }

  async findByWorkout(workoutId: string, actor: AuthenticatedActor) {
    await assertWorkoutAccess(actor, workoutId);
    return this.repository.findByWorkout(workoutId, actor.gymId ?? null);
  }

  async findById(id: string, actor: AuthenticatedActor) {
    const exercise = await this.repository.findById(id, actor.gymId ?? null);
    if (!exercise) {
      throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    }
    await assertWorkoutAccess(actor, exercise.workoutId);
    return exercise;
  }

  async update(id: string, data: Partial<ExerciseInput>, actor: AuthenticatedActor) {
    await this.findById(id, actor);

    const allowedFields: (keyof ExerciseInput)[] = [
      "exerciseName", "sets", "repetitions", "restSeconds",
      "exerciseOrder", "weight", "executionNotes", "intensity", "difficulty", "libraryItemId",
    ];
    const safeData: Partial<ExerciseInput> = {};
    for (const field of allowedFields) {
      if (data[field] !== undefined) {
        Object.assign(safeData, { [field]: data[field] });
      }
    }

    if (Object.keys(safeData).length === 0) {
      throw new AppError("Informe ao menos um campo para atualizar.", 400, "EMPTY_UPDATE");
    }

    validateExercise(safeData);
    if (safeData.libraryItemId) {
      const libraryItem = await prisma.exerciseLibraryItem.findUnique({
        where: { id: safeData.libraryItemId },
        select: { id: true, active: true },
      });
      if (!libraryItem || !libraryItem.active) {
        throw new AppError("Exercício não encontrado na biblioteca.", 404, "LIBRARY_EXERCISE_NOT_FOUND");
      }
    }
    if (safeData.executionNotes !== undefined && typeof safeData.executionNotes === "string") {
      safeData.executionNotes = safeData.executionNotes.trim() || null;
    }

    const updated = await this.repository.update(id, safeData, actor.gymId ?? null);
    if (!updated) throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    return updated;
  }

  async delete(id: string, actor: AuthenticatedActor) {
    await this.findById(id, actor);
    const deleted = await this.repository.delete(id, actor.gymId ?? null);
    if (!deleted) throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    return deleted;
  }
}
