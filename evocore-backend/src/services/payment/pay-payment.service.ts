import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

export async function payPaymentService(
  id: string,
  actorId: string
) {
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findUnique({
      where: { id },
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
      where: { id },
      data: {
        status: "PAID",
        paidAt: new Date(),
      },
    });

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