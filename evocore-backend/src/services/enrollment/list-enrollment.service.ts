import { prisma } from "../../lib/prisma";

export async function listEnrollmentsService(gymId: string | null) {
  return prisma.enrollment.findMany({
    where: { gymId },
    include: {
      student: {
        include: {
          user: true,
        },
      },
      plan: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}