import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { cancelMercadoPagoCheckoutsForPayment } from "./cancel-mercado-pago-checkouts.service";

export async function cancelPaymentService(id: string, gymId: string | null = null) {
  const current = await prisma.payment.findUnique({
    where: { id, gymId },
  });

  if (!current) {
    throw new AppError("Pagamento não encontrado.", 404);
  }

  if (current.status === "CANCELLED") {
    return current;
  }

  if (current.status === "PAID" || current.status === "REFUNDED") {
    throw new AppError(
      "Um pagamento já confirmado ou reembolsado não pode ser cancelado.",
      409,
      "PAYMENT_NOT_CANCELLABLE"
    );
  }

  // Cancel the remote order first. If Mercado Pago has already processed the
  // payment or cannot confirm cancellation, leave the local invoice untouched.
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

    if (payment.status === "CANCELLED") {
      return payment;
    }

    if (payment.status === "PAID" || payment.status === "REFUNDED") {
      throw new AppError(
        "O pagamento foi confirmado durante o cancelamento e não pode ser cancelado.",
        409,
        "PAYMENT_NOT_CANCELLABLE"
      );
    }

    return tx.payment.update({
      where: { id, gymId },
      data: { status: "CANCELLED" },
    });
  });
}
