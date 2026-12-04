import { prisma } from "../../lib/prisma";

import { AppError } from "../../errors/AppError";

export async function deleteStudentService(
  id: string
) {
  const student =
    await prisma.student.findUnique({
      where: {
        id
      }
    });

  if (!student) {
    throw new AppError(
      "Aluno não encontrado.",
      404
    );
  }

  await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: { id },
      data: { active: false }
    });

    await tx.user.update({
      where: {
        id: student.userId
      },
      data: {
        active: false
      }
    });
  });
}