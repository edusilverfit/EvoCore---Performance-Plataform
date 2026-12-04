import { prisma } from "../../lib/prisma";

export async function listPendingPaymentsService() {
  return prisma.payment.findMany({
    where: {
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