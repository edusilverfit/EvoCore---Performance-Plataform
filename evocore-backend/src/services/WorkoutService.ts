import { Prisma } from "@prisma/client";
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

type ModalityConfig = Record<string, unknown>;

function validateModalityConfig(category: WorkoutCategory, value: unknown): ModalityConfig | undefined {
  if (value === undefined || value === null) {
    if (["CROSSFIT", "FUNCTIONAL", "HYROX"].includes(category)) {
      throw new AppError("Preencha a configuração específica da modalidade.", 400, "INVALID_MODALITY_CONFIG");
    }
    return undefined;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new AppError("Configuração da modalidade inválida.", 400, "INVALID_MODALITY_CONFIG");
  }
  const config = value as Record<string, unknown>;
  const isInt = (input: unknown, min: number, max: number) =>
    Number.isInteger(input) && Number(input) >= min && Number(input) <= max;
  const validName = (input: unknown) => typeof input === "string" && input.trim().length > 0 && input.length <= 100;

  if (category === "CROSSFIT") {
    if (!["AMRAP", "EMOM", "FOR_TIME"].includes(String(config.format)) ||
        !isInt(config.durationMinutes, 1, 240) ||
        (config.rounds !== undefined && !isInt(config.rounds, 1, 100))) {
      throw new AppError("WOD inválido: informe formato e duração válidos; rounds é opcional.", 400, "INVALID_MODALITY_CONFIG");
    }
    return { format: config.format, durationMinutes: config.durationMinutes, ...(config.rounds !== undefined ? { rounds: config.rounds } : {}) };
  }

  if (category === "FUNCTIONAL") {
    if (config.format !== "CIRCUIT" || !isInt(config.rounds, 1, 20) ||
        !isInt(config.workSeconds, 1, 3600) || !isInt(config.restSeconds, 0, 3600) ||
        !Array.isArray(config.stations) || config.stations.length < 1 || config.stations.length > 30 ||
        config.stations.some((station) => !station || typeof station !== "object" || !validName((station as Record<string, unknown>).name))) {
      throw new AppError("Circuito funcional inválido: revise rounds, tempos e estações.", 400, "INVALID_MODALITY_CONFIG");
    }
    return { format: "CIRCUIT", rounds: config.rounds, workSeconds: config.workSeconds, restSeconds: config.restSeconds,
      stations: config.stations.map((station, index) => ({ name: (station as Record<string, string>).name.trim(), order: index + 1 })) };
  }

  if (category === "HYROX") {
    if (config.format !== "HYROX" || !Array.isArray(config.stations) ||
        config.stations.length < 1 || config.stations.length > 20 ||
        config.stations.some((station) => {
          if (!station || typeof station !== "object") return true;
          const item = station as Record<string, unknown>;
          return !validName(item.name) ||
            (item.distanceMeters !== undefined && !isInt(item.distanceMeters, 1, 50000)) ||
            (item.loadKg !== undefined && (typeof item.loadKg !== "number" || !Number.isFinite(item.loadKg) || item.loadKg < 0 || item.loadKg > 1000)) ||
            (item.targetSeconds !== undefined && !isInt(item.targetSeconds, 1, 86400));
        })) {
      throw new AppError("Prescrição Hyrox inválida: revise as estações, distâncias, cargas e tempos.", 400, "INVALID_MODALITY_CONFIG");
    }
    return { format: "HYROX", stations: config.stations.map((station, index) => {
      const item = station as Record<string, unknown>;
      return { name: String(item.name).trim(), order: index + 1,
        ...(item.distanceMeters !== undefined ? { distanceMeters: item.distanceMeters } : {}),
        ...(item.loadKg !== undefined ? { loadKg: item.loadKg } : {}),
        ...(item.targetSeconds !== undefined ? { targetSeconds: item.targetSeconds } : {}) };
    }) };
  }

  throw new AppError("Configuração específica não é aceita para esta modalidade.", 400, "INVALID_MODALITY_CONFIG");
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
  modalityConfig?: unknown;
  phase?: unknown;
};

export class WorkoutService {
  private repository = new WorkoutRepository();

  async create(data: CreateWorkoutInput, actorId: string, role: string, gymId: string | null = null) {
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

    const modalityConfig = validateModalityConfig(category, data.modalityConfig);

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
    const actor: AuthenticatedActor = { id: actorId, role, gymId };

    if (role === "INSTRUCTOR") {
      instructorId = await getInstructorId(actorId, gymId);
      // Instructors can only add workouts to students already assigned to them.
      await assertStudentAccess(actor, data.studentId);
    } else if (role !== "ADMIN") {
      throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
    }

    const student = await prisma.student.findFirst({
      where: { id: data.studentId, gymId },
      select: { id: true, active: true, user: { select: { active: true } } },
    });
    if (!student || !student.active || !student.user.active) {
      throw new AppError("Aluno não encontrado ou inativo.", 404, "STUDENT_NOT_FOUND");
    }

    const instructor = await prisma.instructor.findFirst({
      where: { id: instructorId, gymId },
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
      modalityConfig: _requestedModalityConfig,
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
      ...(modalityConfig ? { modalityConfig: modalityConfig as import("@prisma/client").Prisma.InputJsonValue } : {}),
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

  async findAll(actorId: string, role: string, gymId: string | null = null) {
    if (role === "ADMIN") return this.repository.findAll(undefined, gymId);
    if (role !== "INSTRUCTOR") {
      throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
    }

    await getInstructorId(actorId, gymId);
    return this.repository.findAll(actorId, gymId);
  }

  async findById(id: string, actor: AuthenticatedActor) {
    await assertWorkoutAccess(actor, id);
    const workout = await this.repository.findById(id, actor.gymId ?? null);
    if (!workout) {
      throw new AppError("Treino não encontrado.", 404, "WORKOUT_NOT_FOUND");
    }
    return workout;
  }

  async delete(id: string, actor: AuthenticatedActor) {
    await assertWorkoutAccess(actor, id);
    const sessionCount = await prisma.workoutSession.count({ where: { workoutId: id, workout: { is: { student: { is: { gymId: actor.gymId ?? null } }, instructor: { is: { gymId: actor.gymId ?? null } } } } } });
    if (sessionCount > 0) {
      throw new AppError(
        "Este treino possui sessões registradas. Arquive-o em vez de excluí-lo para preservar o histórico.",
        409,
        "WORKOUT_HAS_SESSION_HISTORY"
      );
    }
    return this.repository.delete(id, actor.gymId ?? null);
  }
}
