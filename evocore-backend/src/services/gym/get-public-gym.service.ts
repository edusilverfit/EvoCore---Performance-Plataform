import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

export async function getPublicGymService(slug: string) {
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug || normalizedSlug.length > 80 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(normalizedSlug)) {
    throw new AppError("Academia não encontrada.", 404, "GYM_NOT_FOUND");
  }

  const gym = await prisma.gym.findUnique({
    where: { slug: normalizedSlug },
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
      membershipPlans: {
        where: { active: true },
        select: { id: true, name: true, price: true, durationMonths: true },
        orderBy: { price: "asc" },
      },
    },
  });

  if (!gym) {
    throw new AppError("Academia não encontrada.", 404, "GYM_NOT_FOUND");
  }

  const { id: _id, ...publicProfile } = gym;
  return publicProfile;
}
