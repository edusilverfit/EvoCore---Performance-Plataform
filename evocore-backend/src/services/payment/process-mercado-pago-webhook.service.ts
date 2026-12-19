import { createHash } from "node:crypto";
import { prisma } from "../../lib/prisma";
import { getMercadoPagoOrder } from "./mercado-pago.client";
import { addMonthsPreservingMonthEnd } from "./recurring-billing.utils";

function toCents(
  value: string | number | { toString(): string } | undefined
): number | null {
  if (value === undefined) return null;
  const amount = Number(
    typeof value === "object" ? value.toString() : value
  );
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

export async function processMercadoPagoOrderWebhook(input: {
  resourceId: string;
  eventType: string;
  action?: string;
}) {
  // The notification body is only a signal. Fetch the order from Mercado Pago
  // and use that response as the authoritative source of payment state.
  const order = await getMercadoPagoOrder(input.resourceId);

  if (
    order.id !== input.resourceId ||
    order.type !== "online" ||
    !order.external_reference
  ) {
    return { duplicate: false, matched: false };
  }

  const eventFingerprint = createHash("sha256")
    .update([
      order.id,
      order.status,
      order.status_detail ?? "",
      order.total_paid_amount ?? "",
      order.last_updated_date ?? "",
    ].join("|"))
    .digest("hex");

  // The notification body event ID is not part of Mercado Pago's HMAC
  // manifest. Deduplicate on the server-verified order snapshot instead.
  const alreadyProcessed = await prisma.mercadoPagoWebhookEvent.findUnique({
    where: { id: eventFingerprint },
    select: { id: true },
  });

  if (alreadyProcessed) {
    return { duplicate: true, matched: true };
  }

  let attempt = await prisma.paymentCheckoutAttempt.findUnique({
    where: { externalOrderId: order.id },
    include: { payment: true },
  });

  // A webhook can arrive before the order-creation HTTP response is persisted.
  // In that narrow race, the external reference identifies the payment, and
  // only an attempt that has not yet been assigned an order can be linked.
  if (!attempt) {
    const payment = await prisma.payment.findUnique({
      where: { id: order.external_reference },
      select: { id: true },
    });

    if (!payment) {
      await prisma.mercadoPagoWebhookEvent.createMany({
        data: [{
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        }],
        skipDuplicates: true,
      });
      return { duplicate: false, matched: false };
    }

    const pendingAttempt = await prisma.paymentCheckoutAttempt.findFirst({
      where: {
        paymentId: payment.id,
        externalOrderId: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!pendingAttempt) {
      await prisma.mercadoPagoWebhookEvent.createMany({
        data: [{
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        }],
        skipDuplicates: true,
      });
      return { duplicate: false, matched: false };
    }

    attempt = await prisma.paymentCheckoutAttempt.update({
      where: { id: pendingAttempt.id },
      data: { externalOrderId: order.id },
      include: { payment: true },
    });
  }

  if (
    attempt.paymentId !== order.external_reference ||
    toCents(order.total_amount) !== toCents(attempt.payment.amount) ||
    ((order.currency ?? order.currency_id) &&
      (order.currency ?? order.currency_id) !== "BRL")
  ) {
    console.error("[mercado-pago] Order validation mismatch", {
      orderId: order.id,
      paymentId: attempt.paymentId,
      amountMatches:
        toCents(order.total_amount) === toCents(attempt.payment.amount),
      currency: order.currency ?? order.currency_id ?? null,
    });

    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT "id"
        FROM "payments"
        WHERE "id" = ${attempt!.paymentId}
        FOR UPDATE
      `;

      const duplicate = await tx.mercadoPagoWebhookEvent.findUnique({
        where: { id: eventFingerprint },
        select: { id: true },
      });

      if (duplicate) return;

      await tx.paymentCheckoutAttempt.update({
        where: { id: attempt!.id },
        data: {
          providerStatus: order.status,
          providerStatusDetail: "local_order_validation_mismatch",
        },
      });

      await tx.mercadoPagoWebhookEvent.create({
        data: {
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        },
      });
    });

    return { duplicate: false, matched: true, rejected: true };
  }

  const transactionPayment = order.transactions?.payments?.find(
    (payment) => payment.status === "processed" && payment.status_detail === "accredited"
  ) ?? order.transactions?.payments?.[0];

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT "id"
      FROM "payments"
      WHERE "id" = ${attempt!.paymentId}
      FOR UPDATE
    `;

    const duplicate = await tx.mercadoPagoWebhookEvent.findUnique({
      where: { id: eventFingerprint },
      select: { id: true },
    });

    if (duplicate) {
      return { duplicate: true, matched: true };
    }

    const payment = await tx.payment.findUnique({
      where: { id: attempt!.paymentId },
    });

    if (!payment) {
      return { duplicate: false, matched: false };
    }

    await tx.paymentCheckoutAttempt.update({
      where: { id: attempt!.id },
      data: {
        externalOrderId: order.id,
        providerStatus: order.status,
        providerStatusDetail: order.status_detail ?? null,
        providerPaymentId: transactionPayment?.id ?? null,
      },
    });

    const wasApproved =
      order.status === "processed" &&
      order.status_detail === "accredited" &&
      (toCents(order.total_paid_amount) ?? -1) >= toCents(payment.amount)!;

    const wasRefunded = order.status === "refunded";

    // A provider-side settlement must never silently override a local
    // cancellation. Record an explicit reconciliation event for an operator.
    if (wasApproved && payment.status === "CANCELLED") {
      const alreadyFlagged =
        attempt!.providerStatusDetail === "paid_after_local_cancellation";

      await tx.paymentCheckoutAttempt.update({
        where: { id: attempt!.id },
        data: { providerStatusDetail: "paid_after_local_cancellation" },
      });

      if (!alreadyFlagged) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "PAYMENT_RECONCILIATION_REQUIRED",
            entityType: "PAYMENT",
            entityId: payment.id,
            metadata: {
              source: "MERCADO_PAGO",
              reason: "paid_after_local_cancellation",
              providerOrderId: order.id,
              providerPaymentId: transactionPayment?.id ?? null,
              amount: order.total_paid_amount ?? order.total_amount,
            },
          },
        });
      }

      await tx.mercadoPagoWebhookEvent.create({
        data: {
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        },
      });

      return {
        duplicate: false,
        matched: true,
        reconciliationRequired: true,
        paymentStatus: payment.status,
      };
    }

    if (
      order.status === "charged_back" ||
      order.status_detail === "partially_refunded"
    ) {
      const reconciliationReason =
        order.status === "charged_back" ? "chargeback" : "partial_refund";
      const alreadyFlagged =
        attempt!.providerStatusDetail === `${reconciliationReason}_review_required`;

      await tx.paymentCheckoutAttempt.update({
        where: { id: attempt!.id },
        data: {
          providerStatusDetail: `${reconciliationReason}_review_required`,
        },
      });

      if (!alreadyFlagged) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "PAYMENT_RECONCILIATION_REQUIRED",
            entityType: "PAYMENT",
            entityId: payment.id,
            metadata: {
              source: "MERCADO_PAGO",
              reason: reconciliationReason,
              providerOrderId: order.id,
              providerStatus: order.status,
              providerStatusDetail: order.status_detail ?? null,
            },
          },
        });
      }

      await tx.mercadoPagoWebhookEvent.create({
        data: {
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        },
      });

      return {
        duplicate: false,
        matched: true,
        reconciliationRequired: true,
        providerStatus: order.status,
      };
    }

    if (wasApproved && payment.status !== "PAID" && payment.status !== "REFUNDED") {
      const paidPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: "PAID",
          paidAt: order.last_updated_date
            ? new Date(order.last_updated_date)
            : new Date(),
        },
      });

      if (payment.enrollmentId && payment.installmentNumber === 1) {
        const pendingEnrollment = await tx.enrollment.findFirst({
          where: { id: payment.enrollmentId, status: "PENDING" },
          select: { id: true, billingInstallments: true },
        });

        if (pendingEnrollment) {
          const activationDate = paidPayment.paidAt ?? new Date();
          await tx.enrollment.update({
            where: { id: pendingEnrollment.id },
            data: {
              status: "ACTIVE",
              startDate: activationDate,
              endDate: addMonthsPreservingMonthEnd(
                activationDate,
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
                  activationDate,
                  installment.installmentNumber - 1
                ),
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "PAYMENT_MARKED_PAID",
          entityType: "PAYMENT",
          entityId: payment.id,
          metadata: {
            source: "MERCADO_PAGO",
            providerOrderId: order.id,
            providerPaymentId: transactionPayment?.id ?? null,
            providerStatus: order.status,
            providerStatusDetail: order.status_detail ?? null,
          },
        },
      });

      await tx.mercadoPagoWebhookEvent.create({
        data: {
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        },
      });

      return {
        duplicate: false,
        matched: true,
        paid: true,
        payment: paidPayment,
      };
    }

    if (wasRefunded && payment.status !== "REFUNDED" && payment.status !== "CANCELLED") {
      const refundedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: { status: "REFUNDED" },
      });

      if (payment.enrollmentId && payment.installmentNumber === 1) {
        await tx.enrollment.updateMany({
          where: {
            id: payment.enrollmentId,
            status: { in: ["PENDING", "ACTIVE"] },
          },
          data: { status: "CANCELLED" },
        });
      }

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "PAYMENT_REFUNDED",
          entityType: "PAYMENT",
          entityId: payment.id,
          metadata: {
            source: "MERCADO_PAGO",
            providerOrderId: order.id,
            providerPaymentId: transactionPayment?.id ?? null,
          },
        },
      });

      await tx.mercadoPagoWebhookEvent.create({
        data: {
          id: eventFingerprint,
          resourceId: order.id,
          eventType: input.eventType,
          action: input.action ?? null,
        },
      });

      return {
        duplicate: false,
        matched: true,
        refunded: true,
        payment: refundedPayment,
      };
    }

    await tx.mercadoPagoWebhookEvent.create({
      data: {
        id: eventFingerprint,
        resourceId: order.id,
        eventType: input.eventType,
        action: input.action ?? null,
      },
    });

    return {
      duplicate: false,
      matched: true,
      paid: false,
      status: order.status,
    };
  });
}
