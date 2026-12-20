import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { cancelMercadoPagoCheckoutsForPayment } from "../payment/cancel-mercado-pago-checkouts.service";

export async function cancelEnrollmentService(id: string, gymId: string | null = null) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id, gymId },
    select: { id: true, status: true, gymId: true },
  });

  if (!enrollment) {
    throw new AppError("Matrícula não encontrada.", 404);
  }

  if (enrollment.status === "CANCELLED") {
    return enrollment;
  }

  // Keep charges from past due dates as debt. A pending charge remains
  // payable throughout its due calendar day, matching overdue reconciliation.
  const startOfTodayUtc = new Date();
  startOfTodayUtc.setUTCHours(0, 0, 0, 0);

  // Cancel provider orders only for installments that are still within
  // their payable window and will be cancelled with the enrollment.
  const pendingPayments = await prisma.payment.findMany({
    where: {
      enrollmentId: id,
      gymId,
      status: "PENDING",
      dueDate: { gte: startOfTodayUtc },
    },
    select: { id: true },
    orderBy: { installmentNumber: "asc" },
  });

  for (const payment of pendingPayments) {
    await cancelMercadoPagoCheckoutsForPayment(payment.id);
  }

  return prisma.$transaction(async (tx) => {
    // Use the same row lock as billing reconciliation so cancellation cannot
    // race with the creation of a new installment.
    await tx.$queryRaw`
      SELECT "id"
      FROM "enrollments"
      WHERE "id" = ${id} AND "gymId" IS NOT DISTINCT FROM ${gymId}
      FOR UPDATE
    `;

    const currentEnrollment = await tx.enrollment.findUnique({
      where: { id, gymId },
    });

    if (!currentEnrollment) {
      throw new AppError("Matrícula não encontrada.", 404);
    }

    if (currentEnrollment.status === "CANCELLED") {
      return currentEnrollment;
    }

    const cancelled = await tx.enrollment.update({
      where: { id, gymId },
      data: { status: "CANCELLED" },
    });

    await tx.payment.updateMany({
      where: {
        enrollmentId: id,
        gymId,
        status: "PENDING",
        dueDate: { gte: startOfTodayUtc },
      },
      data: { status: "CANCELLED" },
    });

    return cancelled;
  });
}
