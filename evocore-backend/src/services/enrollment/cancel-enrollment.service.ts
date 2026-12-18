import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { cancelMercadoPagoCheckoutsForPayment } from "../payment/cancel-mercado-pago-checkouts.service";

export async function cancelEnrollmentService(id: string) {
  const enrollment = await prisma.enrollment.findUnique({
    where: { id },
    select: { id: true, status: true },
  });

  if (!enrollment) {
    throw new AppError("Matrícula não encontrada.", 404);
  }

  if (enrollment.status === "CANCELLED") {
    return enrollment;
  }

  // Cancel any active provider orders before cancelling their local invoices.
  // Overdue invoices are retained as debt; only future PENDING installments
  // are cancelled with the enrollment.
  const pendingPayments = await prisma.payment.findMany({
    where: {
      enrollmentId: id,
      status: "PENDING",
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
      WHERE "id" = ${id}
      FOR UPDATE
    `;

    const currentEnrollment = await tx.enrollment.findUnique({
      where: { id },
    });

    if (!currentEnrollment) {
      throw new AppError("Matrícula não encontrada.", 404);
    }

    if (currentEnrollment.status === "CANCELLED") {
      return currentEnrollment;
    }

    const cancelled = await tx.enrollment.update({
      where: { id },
      data: { status: "CANCELLED" },
    });

    await tx.payment.updateMany({
      where: {
        enrollmentId: id,
        status: "PENDING",
      },
      data: { status: "CANCELLED" },
    });

    return cancelled;
  });
}
