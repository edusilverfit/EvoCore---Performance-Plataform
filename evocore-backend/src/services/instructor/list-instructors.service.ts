import { prisma } from "../../lib/prisma";

export async function listInstructorsService(userId?: string, gymId: string | null = null) {
  return prisma.instructor.findMany({
    where: { gymId, ...(userId ? { userId } : {}) },
    select: {
      id: true,
      specialty: true,
      user: { select: { name: true, email: true, active: true } },
    },
  });
}