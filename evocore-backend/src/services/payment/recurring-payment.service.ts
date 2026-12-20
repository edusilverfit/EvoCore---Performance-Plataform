import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { addMonthsPreservingMonthEnd } from "./recurring-billing.utils";

type EnrollmentWithPlan = Prisma.EnrollmentGetPayload<{
  include: { plan: true };
}>;

/**
 * Ensures the complete installment schedule exists for an enrollment.
 *
 * The database unique key (enrollmentId, installmentNumber) is the final
 * idempotency boundary. skipDuplicates makes concurrent scheduler runs safe.
 * The enrollment's billingAmount is a price snapshot and is never re-read from
 * the mutable membership plan when installments are reconciled.
 */
export async function ensureRecurringInstallments(
  tx: Prisma.TransactionClient,
  enrollment: EnrollmentWithPlan
) {
  const data = Array.from(
    { length: enrollment.billingInstallments },
    (_, index) => ({
      studentId: enrollment.studentId,
      enrollmentId: enrollment.id,
      gymId: enrollment.gymId,
      amount: enrollment.billingAmount,
      dueDate: addMonthsPreservingMonthEnd(enrollment.startDate, index),
      installmentNumber: index + 1,
      status: "PENDING" as const,
    })
  );

  return tx.payment.createMany({
    data,
    skipDuplicates: true,
  });
}

export async function generateRecurringPaymentsForEnrollmentService(
  enrollmentId: string
) {
  return prisma.$transaction(async (tx) => {
    // Coordinate with cancellation by locking the enrollment row before
    // deciding whether additional installments are still allowed.
    await tx.$queryRaw`
      SELECT "id"
      FROM "enrollments"
      WHERE "id" = ${enrollmentId}
      FOR UPDATE
    `;

    const enrollment = await tx.enrollment.findUnique({
      where: { id: enrollmentId },
      include: { plan: true },
    });

    if (!enrollment) {
      throw new AppError("Matrícula não encontrada.", 404);
    }

    if (
      enrollment.status !== "ACTIVE" ||
      enrollment.endDate.getTime() < Date.now()
    ) {
      return { enrollmentId, createdCount: 0 };
    }

    const result = await ensureRecurringInstallments(tx, enrollment);

    return {
      enrollmentId,
      createdCount: result.count,
    };
  });
}

/**
 * Reconciles active enrollments. Each enrollment is processed in its own
 * transaction so one invalid record does not roll back other schedules.
 */
export async function generateRecurringPaymentsService() {
  const enrollments = await prisma.enrollment.findMany({
    where: {
      status: "ACTIVE",
      endDate: { gte: new Date() },
    },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });

  let paymentsCreated = 0;

  for (const enrollment of enrollments) {
    const result = await generateRecurringPaymentsForEnrollmentService(
      enrollment.id
    );
    paymentsCreated += result.createdCount;
  }

  return {
    enrollmentsProcessed: enrollments.length,
    paymentsCreated,
  };
}
