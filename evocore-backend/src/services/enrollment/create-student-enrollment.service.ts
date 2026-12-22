import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { ensureRecurringInstallments } from "../payment/recurring-payment.service";
import { addMonthsPreservingMonthEnd } from "../payment/recurring-billing.utils";

export async function createStudentEnrollmentService(
  userId: string,
  planId: string,
  paymentMethod?: "CREDIT_CARD" | "DEBIT_CARD" | "PIX"
) {
  return prisma.$transaction(async (tx) => {
    const student = await tx.student.findUnique({
      where: { userId },
      include: { user: { select: { active: true } } },
    });

    if (!student || !student.active || !student.user.active) {
      throw new AppError("Conta de aluno não encontrada ou inativa.", 403);
    }

    await tx.$queryRaw`
      WITH advisory_lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(hashtextextended(${student.id}, 0))
      )
      SELECT 1::int AS locked FROM advisory_lock
    `;

    const plan = await tx.membershipPlan.findFirst({
      where: { id: planId, active: true, gymId: student.gymId },
    });

    if (!plan) {
      throw new AppError("Plano não encontrado ou indisponível.", 404);
    }

    const existingEnrollment = await tx.enrollment.findFirst({
      where: {
        studentId: student.id,
        gymId: student.gymId,
        status: { in: ["ACTIVE", "PENDING"] },
      },
      select: { id: true, status: true },
    });

    if (existingEnrollment) {
      throw new AppError(
        existingEnrollment.status === "ACTIVE"
          ? "Você já possui uma matrícula ativa."
          : "Você já possui uma contratação aguardando pagamento.",
        409,
        "ENROLLMENT_ALREADY_EXISTS"
      );
    }

    const startDate = new Date();
    const endDate = addMonthsPreservingMonthEnd(startDate, plan.durationMonths);

    const enrollment = await tx.enrollment.create({
      data: {
        studentId: student.id,
        planId: plan.id,
        gymId: student.gymId,
        startDate,
        endDate,
        status: "PENDING",
        paymentMethod,
        billingAmount: plan.price,
        billingInstallments: plan.durationMonths,
      },
      include: {
        plan: true,
      },
    });

    await ensureRecurringInstallments(tx, enrollment);

    return enrollment;
  });
}
