import { prisma } from "../../lib/prisma";

export const PAYMENT_RECONCILIATION_REASONS = [
  "chargeback_review_required",
  "partial_refund_review_required",
  "paid_after_local_cancellation",
] as const;

export async function listPaymentReconciliationItems(gymId: string | null) {
  const attempts = await prisma.paymentCheckoutAttempt.findMany({
    where: {
      providerStatusDetail: { in: [...PAYMENT_RECONCILIATION_REASONS] },
      payment: { is: { gymId } },
    },
    take: 20,
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      providerStatusDetail: true,
      updatedAt: true,
      payment: {
        select: {
          id: true,
          amount: true,
          status: true,
          dueDate: true,
          student: {
            select: {
              user: { select: { name: true } },
            },
          },
        },
      },
    },
  });

  return attempts.map((attempt) => ({
    id: attempt.id,
    reason: attempt.providerStatusDetail,
    updatedAt: attempt.updatedAt,
    payment: {
      id: attempt.payment.id,
      amount: attempt.payment.amount,
      status: attempt.payment.status,
      dueDate: attempt.payment.dueDate,
      studentName: attempt.payment.student.user.name,
    },
  }));
}
