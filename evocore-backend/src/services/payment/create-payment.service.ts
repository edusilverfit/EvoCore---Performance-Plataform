import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface CreatePaymentDTO {
  studentId: string;
  enrollmentId?: string;
  amount: number;
  dueDate: string;
}

export async function createPaymentService(
  data: CreatePaymentDTO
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

  return prisma.payment.create({
    data: {
      studentId: data.studentId,
      enrollmentId: data.enrollmentId,
      amount: data.amount,
      dueDate: new Date(data.dueDate),
      status: "PENDING",
    },

    include: {
      student: {
        include: {
          user: true,
        },
      },
    },
  });
}