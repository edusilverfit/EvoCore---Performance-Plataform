import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { cancelMercadoPagoCheckoutsForPayment } from "./cancel-mercado-pago-checkouts.service";
import { addMonthsPreservingMonthEnd } from "./recurring-billing.utils";

export async function payPaymentService(
  id: string,
  actorId: string,
  gymId: string | null = null
) {
  // An admin may record a cash/manual payment. First close any still-open
  // provider checkout so the student cannot also pay the same invoice online.
  await cancelMercadoPagoCheckoutsForPayment(id);

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id"
      FROM "payments"
      WHERE "id" = ${id} AND "gymId" IS NOT DISTINCT FROM ${gymId}
      FOR UPDATE
    `;

    const payment = await tx.payment.findUnique({
      where: { id, gymId },
    });

    if (!payment) {
      throw new AppError("Pagamento não encontrado.", 404);
    }

    if (payment.status !== "PENDING" && payment.status !== "OVERDUE") {
      throw new AppError(
        payment.status === "PAID"
          ? "Pagamento já realizado."
          : "Esta cobrança não pode ser marcada como paga.",
        409,
        "PAYMENT_NOT_PAYABLE"
      );
    }

    const paidAt = new Date();
    const paidPayment = await tx.payment.update({
      where: { id, gymId },
      data: {
        status: "PAID",
        paidAt,
      },
    });

    let enrollmentActivated = false;
    if (payment.enrollmentId && payment.installmentNumber === 1) {
      const pendingEnrollment = await tx.enrollment.findFirst({
        where: { id: payment.enrollmentId, status: "PENDING" },
        select: { id: true, billingInstallments: true },
      });

      if (pendingEnrollment) {
        await tx.enrollment.update({
          where: { id: pendingEnrollment.id },
          data: {
            status: "ACTIVE",
            startDate: paidAt,
            endDate: addMonthsPreservingMonthEnd(
              paidAt,
              pendingEnrollment.billingInstallments
            ),
          },
        });

        const installments = await tx.payment.findMany({
          where: { enrollmentId: pendingEnrollment.id },
          select: { id: true, installmentNumber: true },
        });

        for (const installment of installments) {
          if (installment.installmentNumber === null) continue;
          await tx.payment.update({
            where: { id: installment.id },
            data: {
              dueDate: addMonthsPreservingMonthEnd(
                paidAt,
                installment.installmentNumber - 1
              ),
            },
          });
        }
        enrollmentActivated = true;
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
          enrollmentActivated,
        },
      },
    });

    return paidPayment;
  });
}
