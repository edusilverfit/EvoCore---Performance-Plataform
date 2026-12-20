import { beforeEach, describe, expect, it, vi } from "vitest";
import { AssessmentService } from "./AssessmentService";

const mocks = vi.hoisted(() => ({
  findStudent: vi.fn(),
  findExistingAssessment: vi.fn(),
  findInstructor: vi.fn(),
  createAssessment: vi.fn(),
  findAssessmentById: vi.fn(),
  findAssessmentsByStudent: vi.fn(),
  deleteAssessment: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findFirst: mocks.findStudent },
    instructor: { findFirst: mocks.findInstructor },
    physicalAssessment: { findFirst: mocks.findExistingAssessment },
  },
}));

vi.mock("../repositories/AssessmentRepository", () => ({
  AssessmentRepository: class {
    create = mocks.createAssessment;
    findById = mocks.findAssessmentById;
    findByStudent = mocks.findAssessmentsByStudent;
    delete = mocks.deleteAssessment;
  },
}));

describe("AssessmentService", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findStudent.mockResolvedValue({ id: "student-1", active: true, user: { active: true } });
    mocks.findInstructor.mockResolvedValue({ id: "instructor-1", user: { active: true } });

    mocks.findExistingAssessment.mockResolvedValue({ id: "assessment-1", studentId: "student-1" });
    mocks.createAssessment.mockImplementation(async (assessment) => assessment);
    mocks.findAssessmentById.mockResolvedValue({ id: "assessment-1" });
    mocks.findAssessmentsByStudent.mockResolvedValue([]);
    mocks.deleteAssessment.mockResolvedValue({ id: "assessment-1" });
  });

  it("rejects when studentId is missing", async () => {
    await expect(
      new AssessmentService().create({
        instructorId: "instructor-1",
      }, { id: "admin-1", role: "ADMIN" })
    ).rejects.toThrow("studentId é obrigatório");

    expect(mocks.findStudent).not.toHaveBeenCalled();
  });

  it("rejects when instructorId is missing", async () => {
    await expect(
      new AssessmentService().create({
        studentId: "student-1",
      }, { id: "admin-1", role: "ADMIN" })
    ).rejects.toThrow("Instrutor obrigatório.");

    expect(mocks.findStudent).not.toHaveBeenCalled();
  });

  it("rejects invalid weight", async () => {
    await expect(
      new AssessmentService().create({
        studentId: "student-1",
        instructorId: "instructor-1",
        weight: 0,
      }, { id: "admin-1", role: "ADMIN" })
    ).rejects.toThrow("Peso inválido");

    expect(mocks.findStudent).not.toHaveBeenCalled();
  });

  it("rejects invalid height", async () => {
    await expect(
      new AssessmentService().create({
        studentId: "student-1",
        instructorId: "instructor-1",
        height: -1,
      }, { id: "admin-1", role: "ADMIN" })
    ).rejects.toThrow("Altura inválida");

    expect(mocks.findStudent).not.toHaveBeenCalled();
  });

  it("calculates and saves BMI to two decimal places", async () => {
    const result = await new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: 80,
      height: 1.8,
    }, { id: "admin-1", role: "ADMIN" });

    expect(mocks.createAssessment).toHaveBeenCalledWith({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: 80,
      height: 1.8,
      bmi: 24.69,
    });

    expect(result.bmi).toBe(24.69);
  });

  it("sets BMI to null when weight is missing", async () => {
    const result = await new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
      height: 1.8,
    }, { id: "admin-1", role: "ADMIN" });

    expect(result.bmi).toBeNull();
  });

  it("sets BMI to null when height is missing", async () => {
    const result = await new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: 80,
    }, { id: "admin-1", role: "ADMIN" });

    expect(result.bmi).toBeNull();
  });

  it("sets BMI to null when weight and height are missing", async () => {
    const result = await new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
    }, { id: "admin-1", role: "ADMIN" });

    expect(result.bmi).toBeNull();
  });

  it("returns not-found when the student does not exist", async () => {
    mocks.findStudent.mockResolvedValue(null);

    await expect(
      new AssessmentService().create({
        studentId: "missing-student",
        instructorId: "instructor-1",
      }, { id: "admin-1", role: "ADMIN" })
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Aluno não encontrado ou inativo.",
    });

    expect(mocks.findInstructor).not.toHaveBeenCalled();
  });

  it("returns not-found when the instructor does not exist", async () => {
    mocks.findInstructor.mockResolvedValue(null);

    await expect(
      new AssessmentService().create({
        studentId: "student-1",
        instructorId: "missing-instructor",
      }, { id: "admin-1", role: "ADMIN" })
    ).rejects.toMatchObject({
      statusCode: 404,
      message: "Instrutor não encontrado ou inativo.",
    });

    expect(mocks.createAssessment).not.toHaveBeenCalled();
  });

  it("persists only whitelisted assessment fields and derives ownership", async () => {
    await new AssessmentService().create({
      id: "attacker-controlled-id",
      studentId: "student-1",
      instructorId: "instructor-1",
      gymId: "another-gym",
      createdAt: new Date("2000-01-01"),
      bmi: 999,
      weight: 80,
      height: 1.8,
      observations: "  avaliação inicial  ",
    }, { id: "admin-1", role: "ADMIN", gymId: "gym-1" });

    expect(mocks.createAssessment).toHaveBeenCalledWith({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: 80,
      height: 1.8,
      observations: "avaliação inicial",
      bmi: 24.69,
    });
  });

  it("rejects non-finite assessment measurements", async () => {
    await expect(new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
      weight: Number.NaN,
    }, { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_ASSESSMENT_VALUE",
    });
    expect(mocks.createAssessment).not.toHaveBeenCalled();
  });

  it("rejects body fat percentages outside the valid range", async () => {
    await expect(new AssessmentService().create({
      studentId: "student-1",
      instructorId: "instructor-1",
      bodyFatPercentage: 101,
    }, { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_BODY_FAT_PERCENTAGE",
    });
    expect(mocks.createAssessment).not.toHaveBeenCalled();
  });

  it("finds an assessment by ID", async () => {
    const result = await new AssessmentService().findById("assessment-1", { id: "admin-1", role: "ADMIN" });

    expect(mocks.findAssessmentById).toHaveBeenCalledWith("assessment-1", null);
    expect(result).toEqual({ id: "assessment-1" });
  });

  it("finds assessments by student ID", async () => {
    const assessments = [{ id: "assessment-1" }];

    mocks.findAssessmentsByStudent.mockResolvedValue(assessments);

    const result = await new AssessmentService().findByStudent("student-1", { id: "admin-1", role: "ADMIN" });

    expect(mocks.findAssessmentsByStudent).toHaveBeenCalledWith("student-1", null);
    expect(result).toEqual(assessments);
  });

  it("deletes an assessment by ID", async () => {
    const result = await new AssessmentService().delete("assessment-1", { id: "admin-1", role: "ADMIN" });

    expect(mocks.deleteAssessment).toHaveBeenCalledWith("assessment-1", null);
    expect(result).toEqual({ id: "assessment-1" });
  });
});