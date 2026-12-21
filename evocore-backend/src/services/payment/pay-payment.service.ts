import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { cancelMercadoPagoCheckoutsForPayment } from "./cancel-mercado-pago-checkouts.service";
import { activateEnrollmentAfterInitialPayment } from "./activate-enrollment-after-initial-payment.service";

function assertPaymentCanBeMarkedPaid(status: string) {
  if (status === "PAID") {
    throw new AppError("Pagamento já realizado.", 409, "PAYMENT_ALREADY_PAID");
  }

  if (status === "CANCELLED") {
    throw new AppError("Cobrança cancelada.", 409, "PAYMENT_CANCELLED");
  }

  if (status === "REFUNDED") {
    throw new AppError(
      "Um pagamento estornado não pode ser confirmado novamente.",
      409,
      "PAYMENT_ALREADY_REFUNDED"
    );
  }

  if (status !== "PENDING" && status !== "OVERDUE") {
    throw new AppError(
      "Esta cobrança não está disponível para confirmação manual.",
      409,
      "PAYMENT_NOT_PAYABLE"
    );
  }
}

export async function payPaymentService(
  id: string,
  actorId: string,
  gymId: string | null = null
) {
  const current = await prisma.payment.findUnique({
    where: { id, gymId },
    select: { id: true, status: true },
  });

  if (!current) {
    throw new AppError("Pagamento não encontrado.", 404);
  }

  assertPaymentCanBeMarkedPaid(current.status);

  // Close any open provider checkout before recording an offline/manual
  // settlement. If Mercado Pago is processing or has approved the order,
  // this helper refuses to proceed so the invoice cannot be double-settled.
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
      select: {
        id: true,
        status: true,
        gymId: true,
        enrollmentId: true,
        installmentNumber: true,
      },
    });

    if (!payment) {
      throw new AppError("Pagamento não encontrado.", 404);
    }

    // Recheck after obtaining the row lock. A webhook or another admin may
    // have settled the invoice while provider checkout cancellation ran.
    assertPaymentCanBeMarkedPaid(payment.status);

    const paidAt = new Date();
    const paidPayment = await tx.payment.update({
      where: { id, gymId },
      data: {
        status: "PAID",
        paidAt,
      },
    });

    await activateEnrollmentAfterInitialPayment(
      tx,
      payment,
      paidPayment.paidAt ?? paidAt
    );

    await tx.auditLog.create({
      data: {
        actorId,
        action: "PAYMENT_MARKED_PAID",
        entityType: "PAYMENT",
        entityId: id,
        metadata: {
          previousStatus: payment.status,
          newStatus: "PAID",
          source: "MANUAL",
        },
      },
    });

    return paidPayment;
  });
}
