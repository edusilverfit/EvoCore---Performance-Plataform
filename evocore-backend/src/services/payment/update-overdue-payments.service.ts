import { prisma } from "../../lib/prisma";

export async function updateOverduePaymentsService() {
  // A charge remains payable throughout its due calendar day. Comparing the
  // full current timestamp would incorrectly mark today's invoices overdue
  // shortly after their scheduled time.
  const startOfTodayUtc = new Date();
  startOfTodayUtc.setUTCHours(0, 0, 0, 0);

  await prisma.payment.updateMany({
    where: {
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
