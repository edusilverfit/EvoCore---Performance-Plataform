import { prisma } from "../../lib/prisma";

import { updateOverduePaymentsService }
  from "./update-overdue-payments.service";

export async function listOverduePaymentsService() {

  await updateOverduePaymentsService();

  return prisma.payment.findMany({
    where: {
      status: "OVERDUE",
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