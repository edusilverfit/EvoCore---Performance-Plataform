import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

export async function cancelEnrollmentService(
  id: string
) {
  const enrollment =
    await prisma.enrollment.findUnique({
      where: {
        id,
      },
    });

  if (!enrollment) {
    throw new AppError(
      "Matrícula não encontrada.",
      404
    );
  }

  return prisma.enrollment.update({
    where: {
      id,
    },

    data: {
      status: "CANCELLED",
    },
  });
}