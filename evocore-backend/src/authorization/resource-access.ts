import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export type AuthenticatedActor = {
  id: string;
  role: "ADMIN" | "INSTRUCTOR" | "STUDENT" | string;
};

export function instructorStudentScope(userId: string) {
  return {
    OR: [
      { workouts: { some: { instructor: { is: { userId } } } } },
      { assessments: { some: { instructor: { is: { userId } } } } },
      { appointments: { some: { instructor: { is: { userId } } } } },
    ],
  };
}

function forbiddenResource() {
  return new AppError("Recurso não encontrado.", 404, "RESOURCE_NOT_FOUND");
}

export async function getInstructorId(userId: string): Promise<string> {
  const instructor = await prisma.instructor.findUnique({
    where: { userId },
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
  if (actor.role === "ADMIN") return;

  if (actor.role !== "INSTRUCTOR") {
    throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
  }

  const student = await prisma.student.findFirst({
    where: {
      id: studentId,
      active: true,
      user: { is: { active: true } },
      ...instructorStudentScope(actor.id),
    },
    select: { id: true },
  });

  if (!student) throw forbiddenResource();
}

export async function assertWorkoutAccess(
  actor: AuthenticatedActor,
  workoutId: string
) {
  const workout = await prisma.workout.findFirst({
    where: {
      id: workoutId,
      ...(actor.role === "INSTRUCTOR"
        ? { instructor: { is: { userId: actor.id } } }
        : actor.role === "STUDENT"
          ? { student: { is: { userId: actor.id } } }
          : {}),
    },
    select: { id: true, studentId: true, instructorId: true },
  });

  if (!workout || !["ADMIN", "INSTRUCTOR", "STUDENT"].includes(actor.role)) {
    throw forbiddenResource();
  }

  return workout;
}

export async function assertAssessmentAccess(
  actor: AuthenticatedActor,
  assessmentId: string
) {
  const assessment = await prisma.physicalAssessment.findUnique({
    where: { id: assessmentId },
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
  const measurement = await prisma.bodyMeasurement.findUnique({
    where: { id: measurementId },
    select: { assessmentId: true },
  });

  if (!measurement) throw forbiddenResource();

  await assertAssessmentAccess(actor, measurement.assessmentId);
}

export async function assertProgressPhotoAccess(
  actor: AuthenticatedActor,
  progressPhotoId: string
) {
  const photo = await prisma.progressPhoto.findUnique({
    where: { id: progressPhotoId },
    select: { assessmentId: true },
  });

  if (!photo) throw forbiddenResource();

  await assertAssessmentAccess(actor, photo.assessmentId);
}
