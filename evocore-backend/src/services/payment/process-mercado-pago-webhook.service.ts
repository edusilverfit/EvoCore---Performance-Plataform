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

  // Fingerprint the complete financial snapshot, not only the order's
  // top-level status/timestamp. Refund details can evolve independently in
  // provider payloads, and must not be hidden by an identical timestamp.
  const paymentSnapshot = (order.transactions?.payments ?? [])
    .map((payment) => ({
      id: payment.id ?? null,
      amount: payment.amount ?? null,
      paidAmount: payment.paid_amount ?? null,
      refundedAmount: payment.refunded_amount ?? null,
      status: payment.status ?? null,
      statusDetail: payment.status_detail ?? null,
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

  const refundSnapshot = (order.transactions?.refunds ?? [])
    .map((refund) => ({
      id: refund.id ?? null,
      transactionId: refund.transaction_id ?? null,
      referenceId: refund.reference_id ?? null,
      amount: refund.amount ?? null,
      status: refund.status ?? null,
    }))
    .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));

  const eventFingerprint = createHash("sha256")
    .update(JSON.stringify({
      orderId: order.id,
      type: order.type,
      externalReference: order.external_reference,
      status: order.status,
      statusDetail: order.status_detail ?? null,
      totalAmount: order.total_amount ?? null,
      totalPaidAmount: order.total_paid_amount ?? null,
      currency: order.currency ?? order.currency_id ?? null,
      lastUpdatedDate: order.last_updated_date ?? null,
      payments: paymentSnapshot,
      refunds: refundSnapshot,
    }))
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

  const paymentRelations = {
    student: { select: { id: true, gymId: true } },
    enrollment: {
      select: {
        id: true,
        studentId: true,
        gymId: true,
        plan: { select: { gymId: true } },
      },
    },
  };

  let attempt = await prisma.paymentCheckoutAttempt.findUnique({
    where: { externalOrderId: order.id },
    include: { payment: { include: paymentRelations } },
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
      // Do not persist unmatched notifications as processed. Mercado Pago may
      // retry while checkout creation is still persisting its order ID; a later
      // delivery must be allowed to correlate and reconcile the payment.
      return { duplicate: false, matched: false, retryable: true };
    }

    const pendingAttempt = await prisma.paymentCheckoutAttempt.findFirst({
      where: {
        paymentId: payment.id,
        externalOrderId: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (!pendingAttempt) {
      // Ask the provider to retry: returning HTTP 2xx would acknowledge and
      // stop delivery retries before the checkout attempt can be correlated.
      return { duplicate: false, matched: false, retryable: true };
    }

    attempt = await prisma.paymentCheckoutAttempt.update({
      where: { id: pendingAttempt.id },
      data: { externalOrderId: order.id },
      include: { payment: { include: paymentRelations } },
    });
  }

  const payment = attempt.payment;
  const enrollment = payment.enrollment;
  const tenantRelationsAreConsistent =
    payment.gymId === payment.student.gymId &&
    (!enrollment ||
      (enrollment.studentId === payment.studentId &&
        enrollment.gymId === payment.gymId &&
        enrollment.plan.gymId === payment.gymId));
  const providerCurrency = order.currency ?? order.currency_id;
  const amountMatches =
    toCents(order.total_amount) === toCents(payment.amount);

  if (
    attempt.paymentId !== order.external_reference ||
    !amountMatches ||
    providerCurrency !== "BRL" ||
    !tenantRelationsAreConsistent
  ) {
    console.error("[mercado-pago] Order validation mismatch", {
      orderId: order.id,
      paymentId: attempt.paymentId,
      amountMatches,
      currency: providerCurrency ?? null,
      tenantRelationsAreConsistent,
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

    // Revalidate tenant ownership inside the settlement transaction. The
    // earlier check is useful for fast rejection, but must not be the only
    // guard: related ownership could have changed before this row lock.
    const currentPayment = await tx.payment.findUnique({
      where: { id: attempt!.paymentId },
      include: paymentRelations,
    });

    if (!currentPayment) {
      return { duplicate: false, matched: false };
    }

    const currentTenantRelationsAreConsistent =
      currentPayment.gymId === currentPayment.student.gymId &&
      (!currentPayment.enrollment ||
        (currentPayment.enrollment.studentId === currentPayment.studentId &&
          currentPayment.enrollment.gymId === currentPayment.gymId &&
          currentPayment.enrollment.plan.gymId === currentPayment.gymId));

    if (!currentTenantRelationsAreConsistent) {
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

      return { duplicate: false, matched: true, rejected: true };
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
      toCents(order.total_paid_amount) === toCents(currentPayment.amount);

    const wasRefunded = order.status === "refunded";

    // A provider-side settlement must never silently override a local
    // cancellation. Record an explicit reconciliation event for an operator.
    if (wasApproved && currentPayment.status === "CANCELLED") {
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
            entityId: currentPayment.id,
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
        paymentStatus: currentPayment.status,
      };
    }

    const successfulRefunds = (order.transactions?.refunds ?? []).filter(
      (refund) => refund.status === "processed"
    );
    const refundedAmountCents =
      successfulRefunds.length > 0
        ? successfulRefunds.reduce(
            (total, refund) => total + (toCents(refund.amount) ?? 0),
            0
          )
        : (order.transactions?.payments ?? []).reduce(
            (total, providerPayment) =>
              total + (toCents(providerPayment.refunded_amount) ?? 0),
            0
          );
    const hasRefundAmount =
      successfulRefunds.length > 0 ||
      (order.transactions?.payments ?? []).some(
        (providerPayment) => providerPayment.refunded_amount !== undefined
      );
    const refundedAmount = hasRefundAmount
      ? (refundedAmountCents / 100).toFixed(2)
      : null;
    const hasPartialRefund =
      order.status_detail === "partially_refunded" ||
      order.transactions?.payments?.some(
        (providerPayment) => providerPayment.status_detail === "partially_refunded"
      ) === true;

    if (order.status === "charged_back" || hasPartialRefund) {
      const reconciliationReason =
        order.status === "charged_back" ? "chargeback" : "partial_refund";
      const reconciliationDetail = `${reconciliationReason}_review_required`;
      const alreadyFlagged =
        attempt!.providerStatusDetail === reconciliationDetail;

      await tx.paymentCheckoutAttempt.update({
        where: { id: attempt!.id },
        data: { providerStatusDetail: reconciliationDetail },
      });

      if (!alreadyFlagged) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "PAYMENT_RECONCILIATION_REQUIRED",
            entityType: "PAYMENT",
            entityId: currentPayment.id,
            metadata: {
              source: "MERCADO_PAGO",
              reason: reconciliationReason,
              providerOrderId: order.id,
              providerPaymentId: transactionPayment?.id ?? null,
              providerStatus: order.status,
              providerStatusDetail: order.status_detail ?? null,
              refundedAmount,
              refundIds: successfulRefunds.map((refund) => refund.id ?? null),
              localPaymentStatus: currentPayment.status,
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
        refundedAmount: (refundedAmountCents / 100).toFixed(2),
      };
    }

    if (wasApproved && currentPayment.status !== "PAID" && currentPayment.status !== "REFUNDED") {
      const paidPayment = await tx.payment.update({
        where: { id: currentPayment.id },
        data: {
          status: "PAID",
          paidAt: order.last_updated_date
            ? new Date(order.last_updated_date)
            : new Date(),
        },
      });

      if (currentPayment.enrollmentId && currentPayment.installmentNumber === 1) {
        const pendingEnrollment = await tx.enrollment.findFirst({
          where: { id: currentPayment.enrollmentId, status: "PENDING" },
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
          entityId: currentPayment.id,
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

    if (wasRefunded && currentPayment.status === "CANCELLED") {
      const reconciliationDetail = "refunded_after_local_cancellation";
      const alreadyFlagged =
        attempt!.providerStatusDetail === reconciliationDetail;

      await tx.paymentCheckoutAttempt.update({
        where: { id: attempt!.id },
        data: { providerStatusDetail: reconciliationDetail },
      });

      if (!alreadyFlagged) {
        await tx.auditLog.create({
          data: {
            actorId: null,
            action: "PAYMENT_RECONCILIATION_REQUIRED",
            entityType: "PAYMENT",
            entityId: currentPayment.id,
            metadata: {
              source: "MERCADO_PAGO",
              reason: reconciliationDetail,
              providerOrderId: order.id,
              providerPaymentId: transactionPayment?.id ?? null,
              providerStatus: order.status,
              localPaymentStatus: currentPayment.status,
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
        paymentStatus: currentPayment.status,
      };
    }

    if (wasRefunded && currentPayment.status !== "REFUNDED") {
      const refundedPayment = await tx.payment.update({
        where: { id: currentPayment.id },
        data: { status: "REFUNDED" },
      });

      let cancelledFutureInstallments = 0;

      if (currentPayment.enrollmentId && currentPayment.installmentNumber === 1) {
        await tx.enrollment.updateMany({
          where: {
            id: currentPayment.enrollmentId,
            status: { in: ["PENDING", "ACTIVE"] },
          },
          data: { status: "CANCELLED" },
        });

        const cancellation = await tx.payment.updateMany({
          where: {
            enrollmentId: currentPayment.enrollmentId,
            id: { not: currentPayment.id },
            status: { in: ["PENDING", "OVERDUE"] },
          },
          data: { status: "CANCELLED" },
        });
        cancelledFutureInstallments = cancellation.count;
      }

      await tx.auditLog.create({
        data: {
          actorId: null,
          action: "PAYMENT_REFUNDED",
          entityType: "PAYMENT",
          entityId: currentPayment.id,
          metadata: {
            source: "MERCADO_PAGO",
            providerOrderId: order.id,
            providerPaymentId: transactionPayment?.id ?? null,
            cancelledFutureInstallments,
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
        cancelledFutureInstallments,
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
