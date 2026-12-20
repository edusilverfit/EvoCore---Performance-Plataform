import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface CreatePlanDTO {
  name: string;
  price: number;
  durationMonths: number;
}

export async function createMembershipPlanService(
  data: CreatePlanDTO,
  gymId: string | null = null
) {
  const existingPlan =
    await prisma.membershipPlan.findFirst({
      where: {
        name: data.name,
        gymId,
      },
    });

  if (existingPlan) {
    throw new AppError(
      "Já existe um plano com esse nome.",
      409
    );
  }

  return prisma.membershipPlan.create({
    data: {
      name: data.name,
      gymId,
      price: data.price,
      durationMonths: data.durationMonths,
    },
  });
}