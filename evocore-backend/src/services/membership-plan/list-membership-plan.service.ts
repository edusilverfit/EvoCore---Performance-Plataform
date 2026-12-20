import { prisma } from "../../lib/prisma";

export async function listMembershipPlansService(gymId: string | null) {
  return prisma.membershipPlan.findMany({
    where: { gymId },
    orderBy: {
      price: "asc",
    },
  });
}