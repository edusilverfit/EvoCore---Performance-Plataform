import { beforeEach, describe, expect, it, vi } from "vitest";
import { getStudentEvolution } from "./evolution.tool";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  findAssessments: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    student: { findUnique: mocks.findStudent },
    physicalAssessment: { findMany: mocks.findAssessments },
  },
}));

describe("getStudentEvolution", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findStudent.mockResolvedValue({
      id: "student-1",
      user: { name: "Ana Silva" },
    });
    mocks.findAssessments.mockResolvedValue([
      {
        createdAt: new Date("2026-09-01T00:00:00.000Z"),
        weight: "70.00",
        bodyFatPercentage: "30.00",
        muscleMass: "28.00",
        bmi: "25.00",
      },
      {
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        weight: "67.50",
        bodyFatPercentage: "27.50",
        muscleMass: "29.00",
        bmi: "24.10",
      },
    ]);
  });

  it("returns chronological history and metric changes", async () => {
    const result = await getStudentEvolution("student-1");

    expect(mocks.findAssessments).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { studentId: "student-1" },
        orderBy: { createdAt: "asc" },
      })
    );
    expect(result.assessmentCount).toBe(2);
    expect(result.changes).toEqual({
      weight: { first: 70, latest: 67.5, difference: -2.5 },
      bodyFatPercentage: { first: 30, latest: 27.5, difference: -2.5 },
      muscleMass: { first: 28, latest: 29, difference: 1 },
      bmi: { first: 25, latest: 24.1, difference: -0.9 },
    });
  });

  it("preserves missing measurements as null instead of zero", async () => {
    mocks.findAssessments.mockResolvedValue([
      {
        createdAt: new Date("2026-12-01T00:00:00.000Z"),
        weight: null,
        bodyFatPercentage: null,
        muscleMass: null,
        bmi: null,
      },
    ]);

    const result = await getStudentEvolution("student-1");

    expect(result.changes.weight).toEqual({
      first: null,
      latest: null,
      difference: null,
    });
    expect(result.history[0].weight).toBeNull();
  });

  it("returns not-found for an unknown student", async () => {
    mocks.findStudent.mockResolvedValue(null);

    await expect(
      getStudentEvolution("missing-student")
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.findAssessments).not.toHaveBeenCalled();
  });
});
