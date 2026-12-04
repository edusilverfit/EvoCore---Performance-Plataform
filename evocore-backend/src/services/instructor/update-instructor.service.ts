import { prisma } from "../../lib/prisma";

import { AppError } from "../../errors/AppError";

interface UpdateInstructorDTO {
  id: string;
  specialty?: string;
}

export async function updateInstructorService(
  data: UpdateInstructorDTO
) {
  const instructor =
    await prisma.instructor.findUnique({
      where: {
        id: data.id,
      },
    });

  if (!instructor) {
    throw new AppError(
      "Professor não encontrado.",
      404
    );
  }

  return prisma.instructor.update({
    where: {
      id: data.id,
    },
    data: {
      specialty: data.specialty,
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
}