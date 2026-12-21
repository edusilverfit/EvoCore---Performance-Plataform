import { prisma } from "../../lib/prisma";

export async function listPendingPaymentsService(gymId: string | null) {
  return prisma.payment.findMany({
    where: {
      gymId,
      status: "PENDING",
    },
    include: {
      student: {
        select: {
          id: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });
}