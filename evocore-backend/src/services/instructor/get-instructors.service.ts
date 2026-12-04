import { prisma } from "../../lib/prisma";

import { AppError } from "../../errors/AppError";

export async function getInstructorService(
  id: string
) {
  const instructor =
    await prisma.instructor.findUnique({
      where: {
        id,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
            createdAt: true,
          },
        },
      },
    });

  if (!instructor) {
    throw new AppError(
      "Professor não encontrado.",
      404
    );
  }

  return instructor;
}