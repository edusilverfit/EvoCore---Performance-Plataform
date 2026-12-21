import { prisma } from "../../lib/prisma";

import { updateOverduePaymentsService } from "./update-overdue-payments.service";

export async function listPaymentsService(gymId: string | null) {
  await updateOverduePaymentsService(gymId);

  return prisma.payment.findMany({
    where: { gymId },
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
      enrollment: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}