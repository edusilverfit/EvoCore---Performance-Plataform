import bcrypt from "bcrypt";
import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { generateStudentQrCode } from "../access/generate-student-qr.service";
import { addMonthsPreservingMonthEnd } from "../payment/recurring-billing.utils";
import { ensureRecurringInstallments } from "../payment/recurring-payment.service";
import { createStudentService } from "./create-student.service";

type PublicStudentInput = {
  name: string;
  email: string;
  password: string;
  gymSlug: string;
  planId?: string;
};

export async function registerPublicStudentService(input: PublicStudentInput) {
  const slug = input.gymSlug.trim().toLowerCase();
  const gym = await prisma.gym.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (!gym) {
    throw new AppError("Academia não encontrada. Verifique o link de cadastro.", 404, "GYM_NOT_FOUND");
  }

  if (!input.planId) {
    const { gymSlug: _gymSlug, planId: _planId, ...studentData } = input;
    const result = await createStudentService(studentData, null, gym.id);
    return { ...result, enrollmentId: null, initialPaymentId: null };
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });
  if (existingUser) {
    throw new AppError("E-mail já cadastrado.", 409, "EMAIL_ALREADY_EXISTS");
  }

  const plan = await prisma.membershipPlan.findFirst({
    where: { id: input.planId, gymId: gym.id, active: true },
  });

  if (!plan) {
    throw new AppError("Plano não encontrado ou indisponível para esta academia.", 404, "PLAN_NOT_AVAILABLE");
  }

  const password = await bcrypt.hash(input.password, 10);
  const { tokenHash, qrCode } = await generateStudentQrCode();

  const result = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: input.name.trim(),
        email: normalizedEmail,
        password,
        role: "STUDENT",
      },
      select: { id: true, name: true, email: true, role: true },
    });

    const student = await tx.student.create({
      data: { userId: user.id, gymId: gym.id, qrCodeTokenHash: tokenHash },
    });

    let enrollmentId: string | null = null;
    let initialPaymentId: string | null = null;

    {
      const startDate = new Date();
      const enrollment = await tx.enrollment.create({
        data: {
          studentId: student.id,
          planId: plan.id,
          gymId: gym.id,
          startDate,
          endDate: addMonthsPreservingMonthEnd(startDate, plan.durationMonths),
          status: "PENDING",
          billingAmount: plan.price,
          billingInstallments: plan.durationMonths,
        },
        include: { plan: true },
      });

      await ensureRecurringInstallments(tx, enrollment);
      const initialPayment = await tx.payment.findFirst({
        where: { enrollmentId: enrollment.id, installmentNumber: 1, gymId: gym.id },
        select: { id: true },
      });

      if (!initialPayment) {
        throw new AppError("Não foi possível gerar a cobrança inicial.", 500, "INITIAL_PAYMENT_CREATION_FAILED");
      }

      enrollmentId = enrollment.id;
      initialPaymentId = initialPayment.id;
    }

    await tx.auditLog.create({
      data: {
        actorId: null,
        action: "STUDENT_CREATED",
        entityType: "STUDENT",
        entityId: student.id,
        metadata: {
          source: "PUBLIC_REGISTRATION",
          gymId: gym.id,
          enrollmentId,
        },
      },
    });

    return { user, enrollmentId, initialPaymentId };
  });

  return { ...result, qrCode };
}
