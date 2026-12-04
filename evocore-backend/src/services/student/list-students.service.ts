import { prisma } from "../../lib/prisma";

export async function listStudentsService() {
  return prisma.student.findMany({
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