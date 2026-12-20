import { Prisma, WorkoutSessionStatus } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { assertWorkoutAccess, type AuthenticatedActor } from "../authorization/resource-access";

type Actor = AuthenticatedActor;
const canManage = (actor: Actor) => actor.role === "ADMIN" || actor.role === "INSTRUCTOR";

export class WorkoutSessionService {
  async schedule(workoutId: string, scheduledAtValue: unknown, actor: Actor, notes?: unknown) {
    if (!canManage(actor)) {
      throw new AppError("Somente administradores e instrutores podem agendar sessões.", 403, "ACCESS_DENIED");
    }
    await assertWorkoutAccess(actor, workoutId);
    if (typeof scheduledAtValue !== "string" || !scheduledAtValue.trim()) {
      throw new AppError("Informe a data e o horário da sessão.", 400, "INVALID_SESSION_DATE");
    }
    const scheduledAt = new Date(scheduledAtValue);
    if (Number.isNaN(scheduledAt.getTime())) {
      throw new AppError("Data da sessão inválida.", 400, "INVALID_SESSION_DATE");
    }
    if (notes !== undefined && (typeof notes !== "string" || notes.length > 1000)) {
      throw new AppError("As observações devem ter até 1000 caracteres.", 400, "INVALID_SESSION_NOTES");
    }

    const workout = await prisma.workout.findFirst({
      where: { id: workoutId, student: { is: { gymId: actor.gymId ?? null } }, instructor: { is: { gymId: actor.gymId ?? null } } },
      include: { exercises: { orderBy: { exerciseOrder: "asc" } } },
    });
    if (!workout) throw new AppError("Treino não encontrado.", 404, "WORKOUT_NOT_FOUND");

    const prescriptionSnapshot = {
      category: workout.category,
      modalityConfig: workout.modalityConfig ?? null,
      exercises: workout.exercises.map((exercise) => ({
      id: exercise.id,
      exerciseName: exercise.exerciseName,
      sets: exercise.sets,
      repetitions: exercise.repetitions,
      restSeconds: exercise.restSeconds,
      weight: exercise.weight?.toString() ?? null,
      executionNotes: exercise.executionNotes,
      intensity: exercise.intensity,
      difficulty: exercise.difficulty,
      exerciseOrder: exercise.exerciseOrder,
      libraryItemId: exercise.libraryItemId,
      })),
    } as Prisma.InputJsonValue;

    return prisma.workoutSession.create({
      data: {
        workoutId,
        studentId: workout.studentId,
        scheduledAt,
        prescriptionSnapshot,
        notes: typeof notes === "string" ? notes.trim() || null : null,
      },
    });
  }

  async start(sessionId: string, actor: Actor) {
    const session = await prisma.workoutSession.findUnique({
      where: { id: sessionId },
      select: { id: true, workoutId: true, studentId: true, status: true, startedAt: true, workout: { select: { studentId: true } } },
    });
    if (!session) throw new AppError("Sessão não encontrada.", 404, "SESSION_NOT_FOUND");

    await assertWorkoutAccess(actor, session.workoutId);
    if (session.studentId !== session.workout.studentId) {
      throw new AppError("Sessão inconsistente com o aluno do treino.", 409, "SESSION_OWNERSHIP_MISMATCH");
    }
    if (actor.role === "STUDENT") {
      const ownsSession = await prisma.student.findFirst({
        where: { id: session.studentId, userId: actor.id, gymId: actor.gymId ?? null },
        select: { id: true },
      });
      if (!ownsSession) throw new AppError("Recurso não encontrado.", 404, "RESOURCE_NOT_FOUND");
    }
    if (session.status !== WorkoutSessionStatus.SCHEDULED) {
      throw new AppError("Somente sessões agendadas podem ser iniciadas.", 409, "SESSION_NOT_SCHEDULED");
    }
    if (session.startedAt) {
      throw new AppError("Esta sessão já foi iniciada.", 409, "SESSION_ALREADY_STARTED");
    }

    const updated = await prisma.workoutSession.updateMany({
      where: {
        id: sessionId,
        status: WorkoutSessionStatus.SCHEDULED,
        startedAt: null,
        studentId: session.studentId,
        student: { is: { gymId: actor.gymId ?? null } },
        workout: {
          is: {
            studentId: session.studentId,
            student: { is: { gymId: actor.gymId ?? null } },
            instructor: { is: { gymId: actor.gymId ?? null } },
          },
        },
      },
      data: { startedAt: new Date() },
    });
    if (updated.count !== 1) {
      throw new AppError("A sessão já foi iniciada por outra operação.", 409, "SESSION_STATE_CONFLICT");
    }
    return prisma.workoutSession.findUnique({ where: { id: sessionId } });
  }

  async list(workoutId: string, actor: Actor) {
    await assertWorkoutAccess(actor, workoutId);
    return prisma.workoutSession.findMany({
      where: {
        workoutId,
        student: { is: { gymId: actor.gymId ?? null } },
        workout: {
          is: {
            student: { is: { gymId: actor.gymId ?? null } },
            instructor: { is: { gymId: actor.gymId ?? null } },
          },
        },
      },
      orderBy: { scheduledAt: "desc" },
    });
  }

  async complete(sessionId: string, results: unknown, actor: Actor, notes?: unknown) {
    const session = await prisma.workoutSession.findUnique({
      where: { id: sessionId },
      select: { id: true, workoutId: true, studentId: true, status: true, startedAt: true, prescriptionSnapshot: true, workout: { select: { studentId: true } } },
    });
    if (!session) throw new AppError("Sessão não encontrada.", 404, "SESSION_NOT_FOUND");
    await assertWorkoutAccess(actor, session.workoutId);
    if (session.studentId !== session.workout.studentId) {
      throw new AppError("Sessão inconsistente com o aluno do treino.", 409, "SESSION_OWNERSHIP_MISMATCH");
    }
    if (actor.role === "STUDENT") {
      const ownsSession = await prisma.student.findFirst({
        where: { id: session.studentId, userId: actor.id, gymId: actor.gymId ?? null },
        select: { id: true },
      });
      if (!ownsSession) throw new AppError("Recurso não encontrado.", 404, "RESOURCE_NOT_FOUND");
    }
    if (session.status !== WorkoutSessionStatus.SCHEDULED) {
      throw new AppError("Somente sessões agendadas podem ser concluídas.", 409, "SESSION_NOT_SCHEDULED");
    }
    if (!session.startedAt) {
      throw new AppError("Inicie a sessão antes de registrar os resultados.", 409, "SESSION_NOT_STARTED");
    }
    const invalidResults = () => new AppError("Os resultados dos exercícios são inválidos.", 400, "INVALID_SESSION_RESULTS");
    if (!results || typeof results !== "object" || Array.isArray(results)) throw invalidResults();
    const payload = results as { exercises?: unknown };
    const snapshot = session.prescriptionSnapshot as unknown;
    const prescribed = Array.isArray(snapshot)
      ? snapshot
      : snapshot && typeof snapshot === "object" && "exercises" in snapshot && Array.isArray((snapshot as { exercises: unknown }).exercises)
        ? (snapshot as { exercises: unknown[] }).exercises
        : [];
    if (!Array.isArray(payload.exercises) || payload.exercises.length !== prescribed.length || payload.exercises.length > 100) {
      throw invalidResults();
    }
    const isInteger = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value);
    const snapshotObject = snapshot && typeof snapshot === "object" && !Array.isArray(snapshot)
      ? snapshot as { category?: unknown; modalityConfig?: unknown }
      : {};
    const config = snapshotObject.modalityConfig && typeof snapshotObject.modalityConfig === "object"
      ? snapshotObject.modalityConfig as Record<string, unknown>
      : null;
    const modalityResults = (results as Record<string, unknown>).modalityResults;
    if (config?.format === "AMRAP" || config?.format === "EMOM") {
      const value = modalityResults as Record<string, unknown> | null;
      if (!value || Array.isArray(value) || Object.keys(value).some((key) => !["roundsCompleted", "repsCompleted"].includes(key)) ||
          !isInteger(value.roundsCompleted) || value.roundsCompleted < 0 || value.roundsCompleted > 10000 ||
          !isInteger(value.repsCompleted) || value.repsCompleted < 0 || value.repsCompleted > 100000) throw invalidResults();
    } else if (config?.format === "FOR_TIME") {
      const value = modalityResults as Record<string, unknown> | null;
      if (!value || Array.isArray(value) || Object.keys(value).some((key) => !["roundsCompleted", "repsCompleted", "completionTimeSeconds"].includes(key)) ||
          !isInteger(value.completionTimeSeconds) || value.completionTimeSeconds < 1 || value.completionTimeSeconds > 86400 ||
          (value.roundsCompleted !== undefined && (!isInteger(value.roundsCompleted) || value.roundsCompleted < 0 || value.roundsCompleted > 10000)) ||
          (value.repsCompleted !== undefined && (!isInteger(value.repsCompleted) || value.repsCompleted < 0 || value.repsCompleted > 100000))) throw invalidResults();
    } else if (config?.format === "CIRCUIT" || config?.format === "HYROX") {
      const value = modalityResults as Record<string, unknown> | null;
      const stations = Array.isArray(config.stations) ? config.stations : [];
      if (!value || Array.isArray(value) || Object.keys(value).some((key) => key !== "stationResults") ||
          !Array.isArray(value.stationResults) || value.stationResults.length !== stations.length || stations.length === 0) throw invalidResults();
      const seen = new Set<number>();
      let completedStations = 0;
      for (const raw of value.stationResults) {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw invalidResults();
        const station = raw as Record<string, unknown>;
        const allowed = config.format === "CIRCUIT"
          ? ["stationOrder", "completed", "durationSeconds", "repsCompleted"]
          : ["stationOrder", "completed", "durationSeconds", "distanceMeters", "loadKg"];
        if (Object.keys(station).some((key) => !allowed.includes(key)) ||
            !isInteger(station.stationOrder) || station.stationOrder < 1 || station.stationOrder > stations.length ||
            seen.has(station.stationOrder) || typeof station.completed !== "boolean") throw invalidResults();
        if (station.durationSeconds !== undefined && (!isInteger(station.durationSeconds) || station.durationSeconds < 0 || station.durationSeconds > 86400)) throw invalidResults();
        if (station.repsCompleted !== undefined && (!isInteger(station.repsCompleted) || station.repsCompleted < 0 || station.repsCompleted > 100000)) throw invalidResults();
        if (station.distanceMeters !== undefined && (typeof station.distanceMeters !== "number" || !Number.isFinite(station.distanceMeters) || station.distanceMeters < 0 || station.distanceMeters > 50000)) throw invalidResults();
        if (station.loadKg !== undefined && (typeof station.loadKg !== "number" || !Number.isFinite(station.loadKg) || station.loadKg < 0 || station.loadKg > 1000)) throw invalidResults();
        if (station.completed) completedStations++;
        seen.add(station.stationOrder);
      }
      if (completedStations === 0) throw invalidResults();
    }
    const prescribedById = new Map<string, { exerciseName: string; sets: number }>();
    for (const item of prescribed) {
      if (!item || typeof item !== "object" || !("id" in item) || !("exerciseName" in item) || !("sets" in item)) throw invalidResults();
      const value = item as { id: unknown; exerciseName: unknown; sets: unknown };
      if (typeof value.id !== "string" || typeof value.exerciseName !== "string" || !isInteger(value.sets) || value.sets < 1) throw invalidResults();
      prescribedById.set(value.id, { exerciseName: value.exerciseName, sets: Number(value.sets) });
    }
    const seenExercises = new Set<string>();
    let completedSetCount = 0;
    for (const rawExercise of payload.exercises) {
      if (!rawExercise || typeof rawExercise !== "object" || Array.isArray(rawExercise)) throw invalidResults();
      const exercise = rawExercise as Record<string, unknown>;
      if (Object.keys(exercise).some((key) => !["exerciseId", "exerciseName", "sets"].includes(key))) throw invalidResults();
      if (typeof exercise.exerciseId !== "string" || seenExercises.has(exercise.exerciseId)) throw invalidResults();
      const prescription = prescribedById.get(exercise.exerciseId);
      if (!prescription || exercise.exerciseName !== prescription.exerciseName || !Array.isArray(exercise.sets) || exercise.sets.length !== prescription.sets || exercise.sets.length > 30) throw invalidResults();
      seenExercises.add(exercise.exerciseId);
      const seenSetNumbers = new Set<number>();
      for (const rawSet of exercise.sets) {
        if (!rawSet || typeof rawSet !== "object" || Array.isArray(rawSet)) throw invalidResults();
        const set = rawSet as Record<string, unknown>;
        if (Object.keys(set).some((key) => !["setNumber", "repsCompleted", "loadKg", "restSeconds", "rpe", "completed"].includes(key))) throw invalidResults();
        if (!isInteger(set.setNumber) || set.setNumber < 1 || set.setNumber > prescription.sets || seenSetNumbers.has(set.setNumber)) throw invalidResults();
        if (!isInteger(set.repsCompleted) || set.repsCompleted < 0 || set.repsCompleted > 1000) throw invalidResults();
        if (typeof set.loadKg !== "number" || !Number.isFinite(set.loadKg) || set.loadKg < 0 || set.loadKg > 2000) throw invalidResults();
        if (set.restSeconds !== undefined && (!isInteger(set.restSeconds) || set.restSeconds < 0 || set.restSeconds > 3600)) throw invalidResults();
        if (set.rpe !== undefined && (typeof set.rpe !== "number" || !Number.isFinite(set.rpe) || set.rpe < 1 || set.rpe > 10)) throw invalidResults();
        if (typeof set.completed !== "boolean" || (set.completed && set.repsCompleted < 1)) throw invalidResults();
        if (set.completed) completedSetCount += 1;
        seenSetNumbers.add(set.setNumber);
      }
    }
    if (seenExercises.size !== prescribedById.size || completedSetCount === 0 || JSON.stringify(results).length > 20000) throw invalidResults();
    if (notes !== undefined && (typeof notes !== "string" || notes.length > 1000)) {
      throw new AppError("As observações devem ter até 1000 caracteres.", 400, "INVALID_SESSION_NOTES");
    }

    const updated = await prisma.workoutSession.updateMany({
      where: {
        id: sessionId,
        status: WorkoutSessionStatus.SCHEDULED,
        startedAt: { not: null },
        studentId: session.studentId,
        student: { is: { gymId: actor.gymId ?? null } },
        workout: {
          is: {
            studentId: session.studentId,
            student: { is: { gymId: actor.gymId ?? null } },
            instructor: { is: { gymId: actor.gymId ?? null } },
          },
        },
      },
      data: {
        status: WorkoutSessionStatus.COMPLETED,
        completedAt: new Date(),
        ...(results !== undefined ? { results: results as Prisma.InputJsonValue } : {}),
        ...(typeof notes === "string" ? { notes: notes.trim() || null } : {}),
      },
    });
    if (updated.count !== 1) {
      throw new AppError("A sessão já foi alterada por outra operação.", 409, "SESSION_STATE_CONFLICT");
    }
    return prisma.workoutSession.findUnique({ where: { id: sessionId } });
  }
}
