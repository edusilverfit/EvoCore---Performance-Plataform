import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface CreatePaymentDTO {
  studentId: string;
  enrollmentId?: string;
  amount: number;
  dueDate: string;
}

export async function createPaymentService(
  data: CreatePaymentDTO,
  gymId: string | null = null
) {
  const student =
    await prisma.student.findUnique({
      where: {
        id: data.studentId,
        gymId,
      },
    });

  if (!student) {
    throw new AppError(
      "Aluno não encontrado.",
      404
    );
  }

  if (data.enrollmentId) {
    const enrollment = await prisma.enrollment.findFirst({
      where: { id: data.enrollmentId, studentId: data.studentId, gymId },
      select: { id: true },
    });
    if (!enrollment) throw new AppError("Matrícula não encontrada.", 404);
  }

  return prisma.payment.create({
    data: {
      studentId: data.studentId,
      gymId,
      enrollmentId: data.enrollmentId,
      amount: data.amount,
      dueDate: new Date(data.dueDate),
      status: "PENDING",
    },
    // Do not serialize the full Student or User records. They contain
    // credential material (QR token hashes and password hashes) that the
    // payment-management response does not need.
    include: {
      student: {
        select: {
          id: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });
}