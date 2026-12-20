import { prisma } from "../../lib/prisma";

export async function listPendingPaymentsService(gymId: string | null) {
  return prisma.payment.findMany({
    where: {
      gymId,
      status: "PENDING",
    },
    include: {
      student: {
        include: {
          user: true,
        },
      },
    },
  });
}