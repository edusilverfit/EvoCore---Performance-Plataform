import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface CreateEnrollmentDTO {
  studentId: string;
  planId: string;
}

export async function createEnrollmentService(
  data: CreateEnrollmentDTO
) {
  const student =
    await prisma.student.findUnique({
      where: {
        id: data.studentId,
      },
    });

  if (!student) {
    throw new AppError(
      "Aluno não encontrado.",
      404
    );
  }

  const plan =
    await prisma.membershipPlan.findUnique({
      where: {
        id: data.planId,
      },
    });

  if (!plan) {
    throw new AppError(
      "Plano não encontrado.",
      404
    );
  }

  const activeEnrollment =
    await prisma.enrollment.findFirst({
      where: {
        studentId: data.studentId,
        status: "ACTIVE",
      },
    });

  if (activeEnrollment) {
    throw new AppError(
      "Aluno já possui matrícula ativa.",
      409
    );
  }

  const startDate = new Date();

  const endDate = new Date(startDate);

  endDate.setMonth(
    endDate.getMonth() +
      plan.durationMonths
  );

  return prisma.enrollment.create({
    data: {
      studentId: data.studentId,

      planId: data.planId,

      startDate,

      endDate,

      status: "ACTIVE",
    },

    include: {
      student: {
        include: {
          user: true,
        },
      },

      plan: true,
    },
  });
}