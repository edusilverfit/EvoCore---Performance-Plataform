import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { cancelMercadoPagoCheckoutsForPayment } from "../payment/cancel-mercado-pago-checkouts.service";

export async function cancelEnrollmentService(id: string, gymId: string | null = null) {
  // Persist the local cancellation atomically before calling the external
  // provider. This avoids cancelling a checkout while the enrollment remains
  // active if the database transaction subsequently fails.
  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id" FROM "enrollments"
      WHERE "id" = ${id} AND "gymId" IS NOT DISTINCT FROM ${gymId}
      FOR UPDATE
    `;

    const enrollment = await tx.enrollment.findUnique({ where: { id, gymId } });
    if (!enrollment) throw new AppError("Matrícula não encontrada.", 404);
    if (enrollment.status === "CANCELLED") return { enrollment, checkoutPaymentIds: [] as string[] };

    const startOfTodayUtc = new Date();
    startOfTodayUtc.setUTCHours(0, 0, 0, 0);
    const pendingPayments = await tx.payment.findMany({
      where: { enrollmentId: id, gymId, status: "PENDING", dueDate: { gte: startOfTodayUtc } },
      select: { id: true },
      orderBy: { installmentNumber: "asc" },
    });

    const cancelledEnrollment = await tx.enrollment.update({
      where: { id, gymId }, data: { status: "CANCELLED" },
    });
    await tx.payment.updateMany({
      where: { enrollmentId: id, gymId, status: "PENDING", dueDate: { gte: startOfTodayUtc } },
      data: { status: "CANCELLED" },
    });
    return { enrollment: cancelledEnrollment, checkoutPaymentIds: pendingPayments.map((payment) => payment.id) };
  });

  // Provider cancellation is best-effort after the local state is committed.
  // A failure is surfaced so operations can retry; webhook reconciliation
  // remains responsible for any payment that completed concurrently.
  for (const paymentId of result.checkoutPaymentIds) {
    await cancelMercadoPagoCheckoutsForPayment(paymentId);
  }
  return result.enrollment;
}
