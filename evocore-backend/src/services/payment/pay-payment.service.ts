import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { addMonthsPreservingMonthEnd } from "./recurring-billing.utils";

export async function payPaymentService(
  id: string,
  actorId: string,
  gymId: string | null = null
) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id, gymId },
    });

    if (!payment) {
      throw new AppError(
        "Pagamento não encontrado.",
        404
      );
    }

    if (payment.status === "PAID") {
      throw new AppError(
        "Pagamento já realizado.",
        409
      );
    }

    if (payment.status === "CANCELLED") {
      throw new AppError(
        "Cobrança cancelada.",
        409
      );
    }

    const paidPayment = await tx.payment.update({
      where: { id, gymId },
      data: {
        status: "PAID",
        paidAt: new Date(),
      },
    });

    // A manually confirmed first installment activates the requested enrollment.
    if (payment.enrollmentId && payment.installmentNumber === 1) {
      const enrollment = await tx.enrollment.findFirst({
        where: { id: payment.enrollmentId, gymId, status: "PENDING", paymentMethod: { not: null } },
      });
      if (enrollment) {
        const activationDate = paidPayment.paidAt ?? new Date();
        await tx.enrollment.update({
          where: { id: enrollment.id },
          data: {
            status: "ACTIVE",
            startDate: activationDate,
            endDate: addMonthsPreservingMonthEnd(activationDate, enrollment.billingInstallments),
          },
        });
        const installments = await tx.payment.findMany({
          where: { enrollmentId: enrollment.id },
          select: { id: true, installmentNumber: true },
        });
        for (const installment of installments) {
          if (installment.installmentNumber === null) continue;
          await tx.payment.update({
            where: { id: installment.id },
            data: { dueDate: addMonthsPreservingMonthEnd(activationDate, installment.installmentNumber - 1) },
          });
        }
      }
    }

    await tx.auditLog.create({
      data: {
        actorId,
        action: "PAYMENT_MARKED_PAID",
        entityType: "PAYMENT",
        entityId: id,
        metadata: {
          previousStatus: payment.status,
          newStatus: "PAID",
        },
      },
    });

    return paidPayment;
  });
}
