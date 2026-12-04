import { beforeEach, describe, expect, it, vi } from "vitest";
import { AssessmentService } from "./AssessmentService";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  findInstructor: vi.fn(),
  createAssessment: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findUnique: mocks.findStudent },
    instructor: { findUnique: mocks.findInstructor },
  },
}));

vi.mock("../repositories/AssessmentRepository", () => ({
  AssessmentRepository: class {
    create = mocks.createAssessment;
  },
}));

describe("AssessmentService", () => {
  beforeEach(() => {
    mocks.findStudent.mockResolvedValue({ id: "student-1" });
    mocks.findInstructor.mockResolvedValue({ id: "instructor-1" });
    mocks.createAssessment.mockImplementation(async (assessment) => assessment);
  });

  it("validates measurement values before querying records", async () => {
    const service = new AssessmentService();

    await expect(
      service.create({
        studentId: "student-1",
        instructorId: "instructor-1",
        weight: 0,
      })
    ).rejects.toThrow("Peso inválido");

    await expect(
      service.create({
        studentId: "student-1",
        instructorId: "instructor-1",
        height: -1,
      })
    ).rejects.toThrow("Altura inválida");

    expect(mocks.findStudent).not.toHaveBeenCalled();
  });

  it("calculates and saves BMI to two decimal places", async () => {
    const result = await new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: 80,
      height: 1.8,
    });

    expect(mocks.createAssessment).toHaveBeenCalledWith({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: 80,
      height: 1.8,
      bmi: 24.69,
    });
    expect(result.bmi).toBe(24.69);
  });

  it("returns not-found when the student does not exist", async () => {
    mocks.findStudent.mockResolvedValue(null);

    await expect(
      new AssessmentService().create({
        studentId: "missing-student",
        instructorId: "instructor-1",
      })
    ).rejects.toMatchObject({ statusCode: 404, message: "Aluno não encontrado" });
    expect(mocks.findInstructor).not.toHaveBeenCalled();
  });
});
