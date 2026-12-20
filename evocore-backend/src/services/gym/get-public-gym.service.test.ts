import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPublicGymService } from "./get-public-gym.service";

const mocks = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock("../../lib/prisma", () => ({ prisma: { gym: { findUnique: mocks.findUnique } } }));

describe("getPublicGymService", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns public gym details and only active membership plans", async () => {
    mocks.findUnique.mockResolvedValue({
      id: "internal-gym-id",
      name: "Evo Fitness",
      slug: "evo-fitness-a1b2c3",
      description: "Treinamento completo",
      phone: null,
      email: "contato@evo.test",
      website: null,
      address: null,
      city: null,
      state: null,
      postalCode: null,
      instagram: null,
      membershipPlans: [{ id: "plan-1", name: "Mensal", price: "99.90", durationMonths: 1 }],
    });

    const result = await getPublicGymService("Evo-Fitness-a1b2c3");
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { slug: "evo-fitness-a1b2c3" },
      select: expect.objectContaining({
        membershipPlans: expect.objectContaining({ where: { active: true } }),
      }),
    }));
    expect(result).not.toHaveProperty("id");
    expect(result.membershipPlans).toHaveLength(1);
  });

  it("rejects invalid slugs without querying the database", async () => {
    await expect(getPublicGymService("../other")).rejects.toMatchObject({
      statusCode: 404, code: "GYM_NOT_FOUND",
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("returns not found for unknown slugs", async () => {
    mocks.findUnique.mockResolvedValue(null);
    await expect(getPublicGymService("unknown-gym")).rejects.toMatchObject({
      statusCode: 404, code: "GYM_NOT_FOUND",
    });
  });
});
