import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export type AuthenticatedActor = {
  id: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT" | string;
  gymId?: string | null;
};

export function instructorStudentScope(userId: string, gymId: string | null = null) {
  return {
    OR: [
      { workouts: { some: { instructor: { is: { userId, gymId } } } } },
      { assessments: { some: { instructor: { is: { userId, gymId } } } } },
      { appointments: { some: { instructor: { is: { userId, gymId } } } } },
    ],
  };
}

function forbiddenResource() {
  return new AppError("Recurso não encontrado.", 404, "RESOURCE_NOT_FOUND");
}

export async function getInstructorId(userId: string, gymId: string | null = null): Promise<string> {
  const instructor = await prisma.instructor.findFirst({
    where: { userId, gymId },
    select: { id: true },
  });

  if (!instructor) {
    throw new AppError(
      "Perfil de instrutor não encontrado.",
      403,
      "INSTRUCTOR_PROFILE_REQUIRED"
    );
  }

  return instructor.id;
}

export async function assertStudentAccess(
  actor: AuthenticatedActor,
  studentId: string
): Promise<void> {
  if (!["ADMIN", "INSTRUCTOR"].includes(actor.role)) {
    throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
  }

  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      gymId: actor.gymId ?? null,
      ...(actor.role === "INSTRUCTOR" ? {
        active: true,
        user: { is: { active: true } },
        ...instructorStudentScope(actor.id, actor.gymId ?? null),
      } : {}),
    },
    select: { id: true },
  });

  if (!student) throw forbiddenResource();
}

export async function assertWorkoutAccess(
  actor: AuthenticatedActor,
  workoutId: string
) {
  if (!["ADMIN", "INSTRUCTOR", "STUDENT"].includes(actor.role)) {
    throw forbiddenResource();
  }

  const workout = await prisma.workout.findFirst({
    where: {
      id: workoutId,
      student: { is: { gymId: actor.gymId ?? null } },
      instructor: { is: { gymId: actor.gymId ?? null } },
      ...(actor.role === "INSTRUCTOR"
        ? { instructor: { is: { userId: actor.id, gymId: actor.gymId ?? null } } }
        : actor.role === "STUDENT"
          ? { student: { is: { userId: actor.id, gymId: actor.gymId ?? null } } }
          : {}),
    },
    select: { id: true, studentId: true, instructorId: true },
  });

  if (!workout) throw forbiddenResource();
  return workout;
}

export async function assertAssessmentAccess(
  actor: AuthenticatedActor,
  assessmentId: string
) {
  const assessment = await prisma.physicalAssessment.findFirst({
    where: {
      id: assessmentId,
      student: { is: { gymId: actor.gymId ?? null } },
      instructor: { is: { gymId: actor.gymId ?? null } },
    },
    select: { id: true, studentId: true },
  });

  if (!assessment) throw forbiddenResource();
  await assertStudentAccess(actor, assessment.studentId);
  return assessment;
}

export async function assertMeasurementAccess(
  actor: AuthenticatedActor,
  measurementId: string
) {
  const measurement = await prisma.bodyMeasurement.findFirst({
    where: {
      id: measurementId,
      assessment: {
        is: {
          student: { is: { gymId: actor.gymId ?? null } },
          instructor: { is: { gymId: actor.gymId ?? null } },
        },
      },
    },
    select: { assessmentId: true },
  });

  if (!measurement) throw forbiddenResource();
  await assertAssessmentAccess(actor, measurement.assessmentId);
}

export async function assertProgressPhotoAccess(
  actor: AuthenticatedActor,
  progressPhotoId: string
) {
  const photo = await prisma.progressPhoto.findFirst({
    where: {
      id: progressPhotoId,
      assessment: {
        is: {
          student: { is: { gymId: actor.gymId ?? null } },
          instructor: { is: { gymId: actor.gymId ?? null } },
        },
      },
    },
    select: { assessmentId: true },
  });

  if (!photo) throw forbiddenResource();
  await assertAssessmentAccess(actor, photo.assessmentId);
}
