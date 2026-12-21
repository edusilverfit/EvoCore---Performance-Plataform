import type { Prisma, Payment } from "@prisma/client";
import { addMonthsPreservingMonthEnd } from "./recurring-billing.utils";

type InitialInstallmentPayment = Pick<
  Payment,
  "enrollmentId" | "installmentNumber" | "gymId"
>;

export async function activateEnrollmentAfterInitialPayment(
  tx: Prisma.TransactionClient,
  payment: InitialInstallmentPayment,
  paidAt: Date
) {
  if (!payment.enrollmentId || payment.installmentNumber !== 1) {
    return false;
  }

  const enrollment = await tx.enrollment.findFirst({
    where: {
      id: payment.enrollmentId,
      gymId: payment.gymId,
      status: "PENDING",
    },
    select: {
      id: true,
      billingInstallments: true,
    },
  });

  if (!enrollment) {
    return false;
  }

  await tx.enrollment.update({
    where: { id: enrollment.id },
    data: {
      status: "ACTIVE",
      startDate: paidAt,
      endDate: addMonthsPreservingMonthEnd(
        paidAt,
        enrollment.billingInstallments
      ),
    },
  });

  const installments = await tx.payment.findMany({
    where: {
      enrollmentId: enrollment.id,
      gymId: payment.gymId,
    },
    select: {
      id: true,
      installmentNumber: true,
    },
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

  return true;
}
