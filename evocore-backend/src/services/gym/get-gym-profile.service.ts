import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

export async function getGymProfileService(gymId: string | null | undefined) {
  if (!gymId) {
    throw new AppError("Nenhuma academia foi selecionada para esta conta.", 409, "GYM_CONTEXT_REQUIRED");
  }

  const gym = await prisma.gym.findUnique({
    where: { id: gymId },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      phone: true,
      email: true,
      website: true,
      address: true,
      city: true,
      state: true,
      postalCode: true,
      instagram: true,
      timezone: true,
    },
  });

  if (!gym) {
    throw new AppError("Academia não encontrada.", 404, "GYM_NOT_FOUND");
  }

  return gym;
}
