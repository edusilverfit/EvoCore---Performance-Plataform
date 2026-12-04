import { prisma } from "../../lib/prisma";

import { updateOverduePaymentsService }
  from "./update-overdue-payments.service";

export async function listPaymentsService() {

  await updateOverduePaymentsService();

  return prisma.payment.findMany({
    include: {
      student: {
        include: {
          user: true,
        },
      },

      enrollment: true,
    },

    orderBy: {
      createdAt: "desc",
    },
  });
}