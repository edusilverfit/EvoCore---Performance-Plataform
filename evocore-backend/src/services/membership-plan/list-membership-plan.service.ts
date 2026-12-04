import { prisma } from "../../lib/prisma";

export async function listMembershipPlansService() {
  return prisma.membershipPlan.findMany({
    orderBy: {
      price: "asc",
    },
  });
}