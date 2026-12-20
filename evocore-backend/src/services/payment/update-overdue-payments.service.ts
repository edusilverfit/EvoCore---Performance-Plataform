import { prisma } from "../../lib/prisma";

export async function updateOverduePaymentsService(gymId: string | null) {
  // A charge remains payable throughout its due calendar day.
  const startOfTodayUtc = new Date();
  startOfTodayUtc.setUTCHours(0, 0, 0, 0);

  await prisma.payment.updateMany({
    where: {
      gymId,
      status: "PENDING",
      dueDate: {
        lt: startOfTodayUtc,
      },
    },
    data: {
      status: "OVERDUE",
    },
  });
}