import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { createMercadoPagoOrder } from "./mercado-pago.client";

const TERMINAL_ORDER_STATUSES = new Set([
  "failed",
  "canceled",
  "cancelled",
  "expired",
  "refunded",
]);

const RECONCILIATION_REQUIRED_DETAILS = new Set([
  "local_order_validation_mismatch",
  "paid_after_local_cancellation",
  "chargeback_review_required",
  "partial_refund_review_required",
]);

export async function createMercadoPagoCheckoutService(
  paymentId: string,
  userId: string,
  gymId: string | null = null
) {
  const checkout = await prisma.$transaction(async (tx) => {
    // Serialize attempts for a single invoice. The persistent idempotency key
    // is reused after network failures so an uncertain retry cannot double-charge.
    await tx.$queryRaw`
      SELECT "id"
      FROM "payments"
      WHERE "id" = ${paymentId} AND "gymId" IS NOT DISTINCT FROM ${gymId}
      FOR UPDATE
    `;

    const payment = await tx.payment.findUnique({
      where: { id: paymentId, gymId },
      include: {
        student: {
          include: {
            user: {
              select: { id: true, email: true, active: true },
            },
          },
        },
        enrollment: {
          include: {
            plan: {
              select: { name: true },
            },
          },
        },
        checkoutAttempts: {
          where: { provider: "MERCADO_PAGO" },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    // Use the same response for a missing invoice and another student's invoice.
    if (!payment || payment.student.userId !== userId || payment.student.gymId !== gymId) {
      throw new AppError(
        "Cobrança não encontrada.",
        404,
        "RESOURCE_NOT_FOUND"
      );
    }

    if (!payment.student.active || !payment.student.user.active) {
      throw new AppError(
        "A conta do aluno está inativa.",
        403,
        "STUDENT_ACCOUNT_INACTIVE"
      );
    }

    if (
      payment.enrollment?.status === "PENDING" &&
      payment.installmentNumber !== 1
    ) {
      throw new AppError(
        "Conclua primeiro o pagamento inicial para ativar sua matrícula.",
        409,
        "INITIAL_INSTALLMENT_REQUIRED"
      );
    }

    if (payment.status !== "PENDING" && payment.status !== "OVERDUE") {
      throw new AppError(
        "Esta cobrança não está disponível para pagamento.",
        409,
        "PAYMENT_NOT_PAYABLE"
      );
    }

    const latestAttempt = payment.checkoutAttempts[0];
    const providerStatus = latestAttempt?.providerStatus?.toLowerCase();
    const requiresReconciliation = Boolean(
      providerStatus === "processed" ||
        providerStatus === "charged_back" ||
        latestAttempt?.providerStatusDetail &&
          RECONCILIATION_REQUIRED_DETAILS.has(
            latestAttempt.providerStatusDetail.toLowerCase()
          )
    );

    if (requiresReconciliation) {
      throw new AppError(
        "Esta cobrança possui uma transação no Mercado Pago que precisa de conciliação antes de uma nova tentativa.",
        409,
        "PAYMENT_RECONCILIATION_REQUIRED"
      );
    }

    const latestIsTerminal = Boolean(
      providerStatus && TERMINAL_ORDER_STATUSES.has(providerStatus)
    );

    if (latestAttempt && !latestIsTerminal) {
      return {
        payment,
        attempt: latestAttempt,
        reused:
          Boolean(latestAttempt.externalOrderId && latestAttempt.checkoutUrl),
      };
    }

    const attempt = await tx.paymentCheckoutAttempt.create({
      data: {
        paymentId: payment.id,
        provider: "MERCADO_PAGO",
        idempotencyKey: randomUUID(),
      },
    });

    return { payment, attempt, reused: false };
  });

  if (checkout.reused && checkout.attempt.checkoutUrl) {
    return {
      provider: "MERCADO_PAGO" as const,
      orderId: checkout.attempt.externalOrderId,
      checkoutUrl: checkout.attempt.checkoutUrl,
    };
  }

  // If the previous request reached Mercado Pago but its response was lost,
  // this same persisted idempotency key returns the original order.
  const planName = checkout.payment.enrollment?.plan.name ?? "Mensalidade EvoCore";
  const installment = checkout.payment.installmentNumber
    ? ` · Parcela ${checkout.payment.installmentNumber}`
    : "";
  const description = `${planName}${installment}`;

  const order = await createMercadoPagoOrder({
    paymentId: checkout.payment.id,
    amount: Number(checkout.payment.amount).toFixed(2),
    description,
    payerEmail: checkout.payment.student.user.email,
    idempotencyKey: checkout.attempt.idempotencyKey,
  });

  const updatedAttempt = await prisma.paymentCheckoutAttempt.update({
    where: { id: checkout.attempt.id },
    data: {
      externalOrderId: order.id,
      checkoutUrl: order.checkout_url,
      providerStatus: order.status,
      providerStatusDetail: order.status_detail,
      providerPaymentId: order.transactions?.payments?.[0]?.id,
    },
  });

  return {
    provider: "MERCADO_PAGO" as const,
    orderId: updatedAttempt.externalOrderId,
    checkoutUrl: updatedAttempt.checkoutUrl,
  };
}
