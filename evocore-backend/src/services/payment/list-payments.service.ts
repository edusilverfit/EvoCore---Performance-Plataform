import { prisma } from "../../lib/prisma";

import { updateOverduePaymentsService } from "./update-overdue-payments.service";

export async function listPaymentsService(gymId: string | null) {
  await updateOverduePaymentsService(gymId);

  return prisma.payment.findMany({
    where: { gymId },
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