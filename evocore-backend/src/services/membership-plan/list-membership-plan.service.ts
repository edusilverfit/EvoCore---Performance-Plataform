import { prisma } from "../../lib/prisma";

export async function listMembershipPlansService(gymId: string | null) {
  return prisma.membershipPlan.findMany({
    orderBy: {
      price: "asc",
    },
  });
}