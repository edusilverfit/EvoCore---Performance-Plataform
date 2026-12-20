import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface UpdateMembershipPlanDTO {
  name?: string;
  price?: number;
  durationMonths?: number;
  active?: boolean;
}

export async function updateMembershipPlanService(
  id: string,
  data: UpdateMembershipPlanDTO,
  gymId: string | null = null
) {
  const plan = await prisma.membershipPlan.findFirst({ where: { id, gymId } });

  if (!plan) {
    throw new AppError("Plano não encontrado.", 404);
  }

  if (Object.keys(data).length === 0) {
    throw new AppError("Informe ao menos um campo para atualizar.", 400);
  }

  if (data.name !== undefined) {
    const duplicate = await prisma.membershipPlan.findFirst({
      where: { name: data.name, gymId, NOT: { id } },
      select: { id: true },
    });

    if (duplicate) {
      throw new AppError("Já existe um plano com esse nome.", 409);
    }
  }

  // Enrollment.billingAmount, billingInstallments and Payment.amount are
  // immutable commercial snapshots. Updating a catalog plan only affects
  // future enrollments; this service intentionally never writes those tables.
  return prisma.membershipPlan.update({
    where: { id, gymId },
    data,
  });
}
