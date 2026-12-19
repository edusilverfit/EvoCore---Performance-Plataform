import { prisma } from "../../lib/prisma";

export async function listPublicMembershipPlansService() {
  return prisma.membershipPlan.findMany({
    where: { active: true },
    select: {
      id: true,
      name: true,
      price: true,
      durationMonths: true,
    },
    orderBy: { price: "asc" },
  });
}
