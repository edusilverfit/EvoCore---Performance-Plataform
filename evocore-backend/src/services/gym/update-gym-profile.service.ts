import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

type GymProfileInput = {
  name?: string;
  description?: string;
  phone?: string;
  email?: string;
  website?: string;
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  instagram?: string;
};

export async function updateGymProfileService(
  gymId: string | null | undefined,
  input: GymProfileInput
) {
  if (!gymId) {
    throw new AppError("Nenhuma academia foi selecionada para esta conta.", 409, "GYM_CONTEXT_REQUIRED");
  }

  const currentGym = await prisma.gym.findUnique({
    where: { id: gymId },
    select: { id: true },
  });

  if (!currentGym) {
    throw new AppError("Academia não encontrada.", 404, "GYM_NOT_FOUND");
  }

  const data = Object.fromEntries(
    Object.entries(input).map(([key, value]) => [
      key,
      typeof value === "string" && value.trim() === "" ? null : value,
    ])
  );

  return prisma.gym.update({
    where: { id: gymId },
    data,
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
    },
  });
}
