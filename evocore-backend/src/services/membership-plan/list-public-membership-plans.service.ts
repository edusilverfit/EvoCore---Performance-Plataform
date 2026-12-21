import { prisma } from "../../lib/prisma";

export async function listPublicMembershipPlansService() {
  return prisma.membershipPlan.findMany({
    // The generic public catalog must not expose plans owned by individual gyms.
    // Gym-specific plans are listed only on /api/gyms/public/:slug.
    where: { active: true, gymId: null },
    select: {
      id: true,
      name: true,
      price: true,
      durationMonths: true,
    },
    orderBy: { price: "asc" },
  });
}
