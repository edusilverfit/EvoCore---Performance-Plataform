import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import type { Prisma } from "@prisma/client";

type GymProfileInput = {
  name?: string; description?: string; phone?: string; email?: string; website?: string;
  address?: string; city?: string; state?: string; postalCode?: string; instagram?: string;
  timezone?: string;
};

export async function updateGymProfileService(gymId: string | null | undefined, input: GymProfileInput) {
  if (!gymId) throw new AppError("Nenhuma academia foi selecionada para esta conta.", 409, "GYM_CONTEXT_REQUIRED");
  const currentGym = await prisma.gym.findUnique({ where: { id: gymId }, select: { id: true } });
  if (!currentGym) throw new AppError("Academia não encontrada.", 404, "GYM_NOT_FOUND");

  if (input.timezone !== undefined) {
    try { new Intl.DateTimeFormat("en-US", { timeZone: input.timezone }).format(new Date()); }
    catch { throw new AppError("Informe um fuso horário IANA válido.", 400, "INVALID_GYM_TIMEZONE"); }
  }

  const nullable = (value: string | undefined) => value === undefined ? undefined : value.trim() === "" ? null : value.trim();
  const data: Prisma.GymUpdateInput = {
    name: input.name, description: nullable(input.description), phone: nullable(input.phone),
    email: nullable(input.email), website: nullable(input.website), address: nullable(input.address),
    city: nullable(input.city), state: nullable(input.state), postalCode: nullable(input.postalCode),
    instagram: nullable(input.instagram), timezone: input.timezone,
  };
  return prisma.gym.update({
    where: { id: gymId }, data,
    select: { id: true, name: true, slug: true, description: true, phone: true, email: true, website: true,
      address: true, city: true, state: true, postalCode: true, instagram: true, timezone: true },
  });
}
