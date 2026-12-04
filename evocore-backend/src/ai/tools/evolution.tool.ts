import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

function toNumber(value: unknown): number | null {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function getChange(first: number | null, latest: number | null) {
  return {
    first,
    latest,
    difference:
      first === null || latest === null
        ? null
        : Number((latest - first).toFixed(2)),
  };
}

export async function getStudentEvolution(studentId: string) {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      id: true,
      user: { select: { name: true } },
    },
  });

  if (!student) {
    throw new AppError("Aluno não encontrado.", 404, "STUDENT_NOT_FOUND");
  }

  const assessments = await prisma.physicalAssessment.findMany({
    where: { studentId },
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      weight: true,
      bodyFatPercentage: true,
      muscleMass: true,
      bmi: true,
    },
  });

  const history = assessments.map((assessment) => ({
    date: assessment.createdAt,
    weight: toNumber(assessment.weight),
    bodyFatPercentage: toNumber(assessment.bodyFatPercentage),
    muscleMass: toNumber(assessment.muscleMass),
    bmi: toNumber(assessment.bmi),
  }));
  const first = history[0];
  const latest = history[history.length - 1];

  return {
    student: {
      id: student.id,
      name: student.user.name,
    },
    assessmentCount: history.length,
    firstAssessmentAt: first?.date ?? null,
    latestAssessmentAt: latest?.date ?? null,
    changes: {
      weight: getChange(first?.weight ?? null, latest?.weight ?? null),
      bodyFatPercentage: getChange(
        first?.bodyFatPercentage ?? null,
        latest?.bodyFatPercentage ?? null
      ),
      muscleMass: getChange(
        first?.muscleMass ?? null,
        latest?.muscleMass ?? null
      ),
      bmi: getChange(first?.bmi ?? null, latest?.bmi ?? null),
    },
    history,
  };
}
