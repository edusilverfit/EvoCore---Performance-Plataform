import { beforeEach, describe, expect, it, vi } from "vitest";
import { listPublicMembershipPlansService } from "./list-public-membership-plans.service";

const mocks = vi.hoisted(() => ({
  membershipPlanFindMany: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    membershipPlan: {
      findMany: mocks.membershipPlanFindMany,
    },
  },
}));

describe("listPublicMembershipPlansService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.membershipPlanFindMany.mockResolvedValue([
      { id: "global-plan", name: "Plano geral", price: "99.90", durationMonths: 1 },
    ]);
  });

  it("returns only active plans that are not owned by an individual gym", async () => {
    const plans = await listPublicMembershipPlansService();

    expect(plans).toHaveLength(1);
    expect(mocks.membershipPlanFindMany).toHaveBeenCalledWith({
      where: { active: true, gymId: null },
      select: {
        id: true,
        name: true,
        price: true,
        durationMonths: true,
      },
      orderBy: { price: "asc" },
    });
  });
});
