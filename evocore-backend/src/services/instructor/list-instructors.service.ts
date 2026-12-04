import { prisma } from "../../lib/prisma";

export async function listInstructorsService(userId?: string) {
  return prisma.instructor.findMany({
    where: userId ? { userId } : undefined,
    select: {
      id: true,
      user: {
        select: {
          name: true,
        },
      },
    },
  });
}