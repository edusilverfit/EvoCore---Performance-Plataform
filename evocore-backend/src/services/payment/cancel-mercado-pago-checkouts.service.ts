import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  cancelMercadoPagoOrder,
  getMercadoPagoOrder,
} from "./mercado-pago.client";

const TERMINAL_ORDER_STATUSES = new Set([
  "failed",
  "canceled",
  "cancelled",
  "expired",
  "refunded",
]);

const CANCELLABLE_ORDER_STATUSES = new Set([
  "created",
  "action_required",
]);

/**
 * Cancels every still-open Mercado Pago order attached to a local invoice.
 * Local cancellation is not committed unless every provider order is either
 * already terminal or successfully cancelled at the provider.
 */
export async function cancelMercadoPagoCheckoutsForPayment(paymentId: string) {
  const attempts = await prisma.paymentCheckoutAttempt.findMany({
    where: { paymentId, provider: "MERCADO_PAGO" },
    orderBy: { createdAt: "asc" },
  });

  for (const attempt of attempts) {
    if (!attempt.externalOrderId) {
      if (
        attempt.providerStatus &&
        TERMINAL_ORDER_STATUSES.has(attempt.providerStatus.toLowerCase())
      ) {
        continue;
      }

      // Do not cancel a local invoice while its order-creation request is in
      // flight or its outcome is uncertain. The client can retry with the same
      // persisted idempotency key, then cancellation can safely continue.
      throw new AppError(
        "O checkout do Mercado Pago ainda está sendo criado. Tente cancelar novamente em instantes.",
        409,
        "PAYMENT_CHECKOUT_CREATION_IN_PROGRESS"
      );
    }

    const order = await getMercadoPagoOrder(attempt.externalOrderId);
    const status = order.status.toLowerCase();

    if (TERMINAL_ORDER_STATUSES.has(status)) {
      await prisma.paymentCheckoutAttempt.update({
        where: { id: attempt.id },
        data: {
          providerStatus: order.status,
          providerStatusDetail: order.status_detail ?? null,
          providerPaymentId: order.transactions?.payments?.[0]?.id ?? null,
        },
      });
      continue;
    }

    if (!CANCELLABLE_ORDER_STATUSES.has(status)) {
      throw new AppError(
        "O Mercado Pago já está processando ou concluiu este pagamento. Atualize o histórico antes de cancelar a cobrança.",
        409,
        "PAYMENT_PROVIDER_ALREADY_PROCESSING"
      );
    }

    const cancelledOrder = await cancelMercadoPagoOrder(
      order.id,
      `${attempt.idempotencyKey}-cancel`
    );

    if (!TERMINAL_ORDER_STATUSES.has(cancelledOrder.status.toLowerCase())) {
      throw new AppError(
        "O Mercado Pago não confirmou o cancelamento do checkout.",
        502,
        "PAYMENT_PROVIDER_CANCELLATION_UNCONFIRMED"
      );
    }

    // Serialize the provider cancellation response with webhook settlement.
    // If a signed webhook already confirmed the invoice, do not overwrite its
    // newer approved order snapshot with a stale cancellation response.
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id"
        FROM "payments"
        WHERE "id" = ${paymentId}
        FOR UPDATE
      `;

      const payment = await tx.payment.findUnique({
        where: { id: paymentId },
        select: { status: true },
      });

      if (payment?.status === "PAID" || payment?.status === "REFUNDED") {
        return;
      }

      await tx.paymentCheckoutAttempt.update({
        where: { id: attempt.id },
        data: {
          providerStatus: cancelledOrder.status,
          providerStatusDetail: cancelledOrder.status_detail ?? null,
          providerPaymentId:
            cancelledOrder.transactions?.payments?.[0]?.id ?? null,
        },
      });
    });
  }
}
