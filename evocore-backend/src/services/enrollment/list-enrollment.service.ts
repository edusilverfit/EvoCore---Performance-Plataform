import { prisma } from "../../lib/prisma";

export async function listEnrollmentsService() {
  return prisma.enrollment.findMany({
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