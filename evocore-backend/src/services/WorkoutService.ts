import { prisma } from "../lib/prisma";
import type { WorkoutCategory, WorkoutPhase } from "@prisma/client";
import { AppError } from "../errors/AppError";
import { WorkoutRepository } from "../repositories/WorkoutRepository";
import {
  assertStudentAccess,
  assertWorkoutAccess,
  getInstructorId,
  type AuthenticatedActor,
} from "../authorization/resource-access";

const workoutCategories = ["STRENGTH", "RUNNING", "CROSSFIT", "FUNCTIONAL", "HYROX"] as const satisfies readonly WorkoutCategory[];
const workoutPhases = ["BASE", "HYPERTROPHY", "STRENGTH", "DELOAD", "CONDITIONING"] as const satisfies readonly WorkoutPhase[];

function isWorkoutCategory(value: unknown): value is WorkoutCategory {
  return workoutCategories.some((category) => category === value);
}

function isWorkoutPhase(value: unknown): value is WorkoutPhase {
  return workoutPhases.some((phase) => phase === value);
}

type CreateWorkoutInput = {
  studentId: string;
  instructorId: string;
  name: string;
  notes?: string;
  category?: unknown;
  goal?: string;
  startDate?: string;
  endDate?: string;
  durationWeeks?: number;
  frequencyPerWeek?: number;
  trainingDays?: string[];
  split?: string;
  phase?: unknown;
};

export class WorkoutService {
  private repository = new WorkoutRepository();

  async create(data: CreateWorkoutInput, actorId: string, role: string) {
    const category = data.category ?? "STRENGTH";
    if (!isWorkoutCategory(category)) {
      throw new AppError("Modalidade de treino inválida.", 400, "INVALID_WORKOUT_CATEGORY");
    }

    if (!data.name?.trim()) {
      throw new AppError("Nome do treino é obrigatório.", 400, "VALIDATION_ERROR");
    }
    if (!data.studentId) {
      throw new AppError("Aluno obrigatório.", 400, "VALIDATION_ERROR");
    }
    if (!data.instructorId) {
      throw new AppError("Instrutor obrigatório.", 400, "VALIDATION_ERROR");
    }
    if (data.goal !== undefined && (typeof data.goal !== "string" || data.goal.length > 500)) {
      throw new AppError("O objetivo deve ter até 500 caracteres.", 400, "INVALID_WORKOUT_GOAL");
    }
    if (data.durationWeeks !== undefined &&
        (!Number.isInteger(data.durationWeeks) || data.durationWeeks < 1 || data.durationWeeks > 52)) {
      throw new AppError("A duração deve estar entre 1 e 52 semanas.", 400, "INVALID_WORKOUT_DURATION");
    }
    if (data.frequencyPerWeek !== undefined &&
        (!Number.isInteger(data.frequencyPerWeek) || data.frequencyPerWeek < 1 || data.frequencyPerWeek > 14)) {
      throw new AppError("A frequência deve estar entre 1 e 14 sessões por semana.", 400, "INVALID_WORKOUT_FREQUENCY");
    }
    const allowedTrainingDays = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];
    if (data.trainingDays !== undefined && (
      !Array.isArray(data.trainingDays) ||
      data.trainingDays.length > 7 ||
      data.trainingDays.some((day) => typeof day !== "string" || !allowedTrainingDays.includes(day)) ||
      new Set(data.trainingDays).size !== data.trainingDays.length
    )) {
      throw new AppError("Selecione dias da semana válidos, sem repetições.", 400, "INVALID_TRAINING_DAYS");
    }

    if (data.split !== undefined && !["A", "B", "C", "D", "E"].includes(data.split)) {
      throw new AppError("A divisão do treino deve ser A, B, C, D ou E.", 400, "INVALID_WORKOUT_SPLIT");
    }

    if (data.phase !== undefined && !isWorkoutPhase(data.phase)) {
      throw new AppError("Fase de periodização inválida.", 400, "INVALID_WORKOUT_PHASE");
    }

    const startDate = data.startDate ? new Date(data.startDate) : undefined;
    const endDate = data.endDate ? new Date(data.endDate) : undefined;
    if (startDate && Number.isNaN(startDate.getTime())) {
      throw new AppError("Data inicial inválida.", 400, "INVALID_WORKOUT_DATE");
    }
    if (endDate && Number.isNaN(endDate.getTime())) {
      throw new AppError("Data final inválida.", 400, "INVALID_WORKOUT_DATE");
    }
    if (startDate && endDate && startDate > endDate) {
      throw new AppError("A data final deve ser igual ou posterior à data inicial.", 400, "INVALID_WORKOUT_DATE_RANGE");
    }

    let instructorId = data.instructorId;
    const actor: AuthenticatedActor = { id: actorId, role };

    if (role === "INSTRUCTOR") {
      instructorId = await getInstructorId(actorId);
      // Instructors can only add workouts to students already assigned to them.
      await assertStudentAccess(actor, data.studentId);
    } else if (role !== "ADMIN") {
      throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
    }

    const student = await prisma.student.findUnique({
      where: { id: data.studentId },
      select: { id: true, active: true, user: { select: { active: true } } },
    });
    if (!student || !student.active || !student.user.active) {
      throw new AppError("Aluno não encontrado ou inativo.", 404, "STUDENT_NOT_FOUND");
    }

    const instructor = await prisma.instructor.findUnique({
      where: { id: instructorId },
      select: { id: true, user: { select: { active: true } } },
    });
    if (!instructor || !instructor.user.active) {
      throw new AppError("Instrutor não encontrado ou inativo.", 404, "INSTRUCTOR_NOT_FOUND");
    }

    const {
      category: _category,
      startDate: _startDate,
      endDate: _endDate,
      phase: _phase,
      instructorId: _requestedInstructorId,
      ...baseData
    } = data;

    const workoutData = {
      ...baseData,
      instructorId,
      name: data.name.trim(),
      category,
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
      ...(data.phase ? { phase: data.phase } : {}),
      ...(data.goal !== undefined ? { goal: data.goal.trim() || null } : {}),
      ...(data.trainingDays !== undefined ? { trainingDays: data.trainingDays } : {}),
      ...(data.split !== undefined ? { split: data.split } : {}),
    };

    return prisma.$transaction(async (tx) => {
      const workout = await this.repository.create(workoutData, tx);
      await tx.auditLog.create({
        data: {
          actorId,
          action: "WORKOUT_CREATED",
          entityType: "WORKOUT",
          entityId: workout.id,
          metadata: {
            studentId: data.studentId,
            instructorId,
            category,
          },
        },
      });
      return workout;
    });
  }

  async findAll(actorId: string, role: string) {
    if (role === "ADMIN") return this.repository.findAll();
    if (role !== "INSTRUCTOR") {
      throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
    }

    await getInstructorId(actorId);
    return this.repository.findAll(actorId);
  }

  async findById(id: string, actor: AuthenticatedActor) {
    await assertWorkoutAccess(actor, id);
    const workout = await this.repository.findById(id);
    if (!workout) {
      throw new AppError("Treino não encontrado.", 404, "WORKOUT_NOT_FOUND");
    }
    return workout;
  }

  async delete(id: string, actor: AuthenticatedActor) {
    await assertWorkoutAccess(actor, id);
    return this.repository.delete(id);
  }
}
