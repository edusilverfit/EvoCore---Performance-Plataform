import { prisma } from "../../lib/prisma";

export async function listStudentsService(gymId: string | null) {
  return prisma.student.findMany({
    where: { gymId },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });
}