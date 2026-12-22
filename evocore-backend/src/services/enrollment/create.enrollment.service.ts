import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { ensureRecurringInstallments } from "../payment/recurring-payment.service";
import { addMonthsPreservingMonthEnd } from "../payment/recurring-billing.utils";

interface CreateEnrollmentDTO {
  studentId: string;
  planId: string;
  paymentMethod?: "CREDIT_CARD" | "DEBIT_CARD" | "PIX";
}

export async function createEnrollmentService(
  data: CreateEnrollmentDTO,
  gymId: string | null = null
) {
  return prisma.$transaction(async (tx) => {
    // Serialize enrollment creation per student. The lock is transaction-scoped
    // and returns a scalar because PostgreSQL's advisory-lock function returns void.
    await tx.$queryRaw`
      WITH advisory_lock AS MATERIALIZED (
        SELECT pg_advisory_xact_lock(
          hashtextextended(${data.studentId}, 0)
        )
      )
      SELECT 1::int AS locked
      FROM advisory_lock
    `;

    const student = await tx.student.findUnique({
      where: { id: data.studentId, gymId },
    });

    if (!student || !student.active) {
      throw new AppError("Aluno não encontrado ou inativo.", 404);
    }

    const plan = await tx.membershipPlan.findUnique({
      where: { id: data.planId, gymId },
    });

    if (!plan || !plan.active) {
      throw new AppError("Plano não encontrado ou inativo.", 404);
    }

    const activeEnrollment = await tx.enrollment.findFirst({
      where: {
        studentId: data.studentId,
        gymId,
        status: { in: ["ACTIVE", "PENDING"] },
      },
    });

    if (activeEnrollment) {
      throw new AppError(
        activeEnrollment.status === "ACTIVE"
          ? "Aluno já possui matrícula ativa."
          : "Aluno já possui uma contratação aguardando pagamento.",
        409
      );
    }

    const startDate = new Date();
    const endDate = addMonthsPreservingMonthEnd(
      startDate,
      plan.durationMonths
    );

    const enrollment = await tx.enrollment.create({
      data: {
        studentId: data.studentId,
        planId: data.planId,
        gymId,
        startDate,
        endDate,
        status: "ACTIVE",
        paymentMethod: data.paymentMethod,
        // Freeze the negotiated monthly amount for the full enrollment term.
        billingAmount: plan.price,
        billingInstallments: plan.durationMonths,
      },
      include: {
        student: {
          include: {
            user: true,
          },
        },
        plan: true,
      },
    });

    // Enrollment and every scheduled charge commit or roll back together.
    await ensureRecurringInstallments(tx, enrollment);

    return enrollment;
  });
}
