


import { prisma } from "../../lib/prisma";

import { AppError } from "../../errors/AppError";

export async function deleteInstructorService(
  id: string
) {
  const instructor =
    await prisma.instructor.findUnique({
      where: {
        id,
      },
    });

  if (!instructor) {
    throw new AppError(
      "Professor não encontrado.",
      404
    );
  }

  return prisma.user.update({
    where: {
      id: instructor.userId,
    },
    data: {
      active: false,
    },
  });
}