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