import { beforeEach, describe, expect, it, vi } from "vitest";
import { getGymProfileService } from "./get-gym-profile.service";
import { updateGymProfileService } from "./update-gym-profile.service";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: { gym: { findUnique: mocks.findUnique, update: mocks.update } },
}));

describe("Gym profile services", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue({ id: "gym-1" });
    mocks.update.mockResolvedValue({
      id: "gym-1", name: "Evo Fitness", slug: "evo-fitness-123abc",
      description: "Treinamento", phone: null, email: null, website: null,
      address: null, city: null, state: null, postalCode: null, instagram: null,
    });
  });

  it("loads only the active gym profile", async () => {
    await getGymProfileService("gym-1");
    expect(mocks.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "gym-1" },
      select: expect.objectContaining({ id: true, slug: true, email: true }),
    }));
  });

  it("rejects profile access without a resolved gym context", async () => {
    await expect(getGymProfileService(null)).rejects.toMatchObject({
      statusCode: 409, code: "GYM_CONTEXT_REQUIRED",
    });
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("updates only the active gym and converts blank optional values to null", async () => {
    await updateGymProfileService("gym-1", {
      name: "Evo Fitness",
      phone: "",
      city: "Barretos",
    });

    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "gym-1" },
      data: { name: "Evo Fitness", phone: null, city: "Barretos" },
    }));
  });

  it("rejects updates without a resolved gym context", async () => {
    await expect(updateGymProfileService(undefined, { name: "Evo Fitness" })).rejects.toMatchObject({
      statusCode: 409, code: "GYM_CONTEXT_REQUIRED",
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("returns not found when the selected gym no longer exists", async () => {
    mocks.findUnique.mockResolvedValue(null);
    await expect(updateGymProfileService("missing-gym", { name: "Evo Fitness" })).rejects.toMatchObject({
      statusCode: 404, code: "GYM_NOT_FOUND",
    });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
