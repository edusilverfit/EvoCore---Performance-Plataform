import { prisma } from "../../lib/prisma";

import { updateOverduePaymentsService } from "./update-overdue-payments.service";

export async function listOverduePaymentsService(gymId: string | null) {
  await updateOverduePaymentsService(gymId);

  return prisma.payment.findMany({
    where: {
      gymId,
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