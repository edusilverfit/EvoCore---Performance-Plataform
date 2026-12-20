import { prisma } from "../../lib/prisma";

import { AppError } from "../../errors/AppError";

export async function deleteStudentService(
  id: string,
  gymId: string | null = null
) {
  const student =
    await prisma.student.findUnique({
      where: {
        id,
        gymId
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
      where: { id, gymId },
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