import { prisma } from "../../lib/prisma";

export async function listStudentsService(gymId: string | null) {
  return prisma.student.findMany({
    where: { gymId },
    select: {
      id: true,
      userId: true,
      phone: true,
      birthDate: true,
      address: true,
      active: true,
      createdAt: true,
      updatedAt: true,
      gymId: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          active: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });
}
