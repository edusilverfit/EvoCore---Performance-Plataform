import { beforeEach, describe, expect, it, vi } from "vitest";
import { ExerciseLibraryService } from "./ExerciseLibraryService";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    exerciseLibraryItem: {
      findMany: mocks.findMany,
      findUnique: mocks.findUnique,
      findFirst: mocks.findFirst,
      create: mocks.create,
      update: mocks.update,
    },
  },
}));

describe("ExerciseLibraryService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
    mocks.findUnique.mockResolvedValue(null);
    mocks.findFirst.mockResolvedValue(null);
    mocks.create.mockResolvedValue({ id: "catalog-1", name: "Supino reto" });
    mocks.update.mockResolvedValue({ id: "catalog-1", active: false });
  });

  it("filters active library entries by search term", async () => {
    await new ExerciseLibraryService().list("peito");
    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        active: true,
        OR: expect.arrayContaining([
          expect.objectContaining({ muscleGroup: { contains: "peito", mode: "insensitive" } }),
        ]),
      }),
    }));
  });

  it("creates a normalized catalog entry", async () => {
    await new ExerciseLibraryService().create({
      name: " Supino reto ",
      muscleGroup: " Peitoral ",
      equipment: " Barra ",
    });
    expect(mocks.create).toHaveBeenCalledWith({
      data: {
        name: "Supino reto",
        muscleGroup: "Peitoral",
        equipment: "Barra",
      },
    });
  });

  it("rejects duplicate exercise names", async () => {
    mocks.findFirst.mockResolvedValue({ id: "existing" });
    await expect(new ExerciseLibraryService().create({
      name: "Supino reto",
      muscleGroup: "Peitoral",
    })).rejects.toMatchObject({ statusCode: 409, code: "EXERCISE_ALREADY_EXISTS" });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("rejects missing required catalog fields", async () => {
    await expect(new ExerciseLibraryService().create({
      name: " ",
      muscleGroup: "Peitoral",
    })).rejects.toMatchObject({ statusCode: 400, code: "VALIDATION_ERROR" });
  });

  it("updates only supplied fields", async () => {
    mocks.findUnique.mockResolvedValue({ id: "catalog-1", name: "Supino reto", active: true });
    await new ExerciseLibraryService().update("catalog-1", {
      name: "  Supino inclinado ",
      active: false,
    } as never);
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "catalog-1" },
      data: { name: "Supino inclinado" },
    });
  });

  it("deactivates an entry without deleting its references", async () => {
    mocks.findUnique.mockResolvedValue({ id: "catalog-1", active: true });
    await new ExerciseLibraryService().deactivate("catalog-1");
    expect(mocks.update).toHaveBeenCalledWith({
      where: { id: "catalog-1" },
      data: { active: false },
    });
  });
});
