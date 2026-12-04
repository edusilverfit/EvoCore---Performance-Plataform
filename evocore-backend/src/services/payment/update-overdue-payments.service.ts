import { prisma } from "../../lib/prisma";

export async function updateOverduePaymentsService() {
  const today = new Date();

  await prisma.payment.updateMany({
    where: {
      status: "PENDING",

      dueDate: {
        lt: today,
      },
    },

    data: {
      status: "OVERDUE",
    },
  });
}