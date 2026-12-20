import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  studentFindFirst: vi.fn(),
  instructorFindFirst: vi.fn(),
  workoutFindFirst: vi.fn(),
  assessmentFindFirst: vi.fn(),
  measurementFindFirst: vi.fn(),
  progressPhotoFindFirst: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findFirst: mocks.studentFindFirst },
    instructor: { findFirst: mocks.instructorFindFirst },
    workout: { findFirst: mocks.workoutFindFirst },
    physicalAssessment: { findFirst: mocks.assessmentFindFirst },
    bodyMeasurement: { findFirst: mocks.measurementFindFirst },
    progressPhoto: { findFirst: mocks.progressPhotoFindFirst },
  },
}));

import {
  assertAssessmentAccess,
  assertMeasurementAccess,
  assertProgressPhotoAccess,
  assertStudentAccess,
  assertWorkoutAccess,
  getInstructorId,
  instructorStudentScope,
} from "./resource-access";

describe("tenant-aware resource access", () => {
  beforeEach(() => vi.clearAllMocks());

  it("builds instructor assignment scope constrained to the active gym", () => {
    expect(instructorStudentScope("instructor-user-1", "gym-1")).toEqual({
      OR: [
        { workouts: { some: { instructor: { is: { userId: "instructor-user-1", gymId: "gym-1" } } } } },
        { assessments: { some: { instructor: { is: { userId: "instructor-user-1", gymId: "gym-1" } } } } },
        { appointments: { some: { instructor: { is: { userId: "instructor-user-1", gymId: "gym-1" } } } } },
      ],
    });
  });

  it("requires administrators to own the student in the active gym", async () => {
    mocks.studentFindFirst.mockResolvedValue(null);
    await expect(assertStudentAccess({ id: "admin-1", role: "ADMIN", gymId: "gym-1" }, "student-2"))
      .rejects.toMatchObject({ statusCode: 404, code: "RESOURCE_NOT_FOUND" });
    expect(mocks.studentFindFirst).toHaveBeenCalledWith({
      where: { id: "student-2", gymId: "gym-1" },
      select: { id: true },
    });
  });

  it("allows an instructor to access only assigned students in their gym", async () => {
    mocks.studentFindFirst.mockResolvedValue({ id: "student-1" });
    await expect(assertStudentAccess(
      { id: "instructor-user-1", role: "INSTRUCTOR", gymId: "gym-1" }, "student-1"
    )).resolves.toBeUndefined();
    expect(mocks.studentFindFirst).toHaveBeenCalledWith({
      where: {
        id: "student-1",
        gymId: "gym-1",
        active: true,
        user: { is: { active: true } },
        ...instructorStudentScope("instructor-user-1", "gym-1"),
      },
      select: { id: true },
    });
  });

  it("resolves the instructor profile within the active gym", async () => {
    mocks.instructorFindFirst.mockResolvedValue({ id: "instructor-1" });
    await expect(getInstructorId("instructor-user-1", "gym-1")).resolves.toBe("instructor-1");
    expect(mocks.instructorFindFirst).toHaveBeenCalledWith({
      where: { userId: "instructor-user-1", gymId: "gym-1" },
      select: { id: true },
    });
  });

  it("requires workout, student, and instructor to belong to the active gym", async () => {
    mocks.workoutFindFirst.mockResolvedValue({
      id: "workout-1", studentId: "student-1", instructorId: "instructor-1",
    });
    await assertWorkoutAccess({ id: "admin-1", role: "ADMIN", gymId: "gym-1" }, "workout-1");
    expect(mocks.workoutFindFirst).toHaveBeenCalledWith({
      where: {
        id: "workout-1",
        student: { is: { gymId: "gym-1" } },
        instructor: { is: { gymId: "gym-1" } },
      },
      select: { id: true, studentId: true, instructorId: true },
    });
  });

  it("restricts instructors to their own workouts in the active gym", async () => {
    mocks.workoutFindFirst.mockResolvedValue(null);
    await expect(assertWorkoutAccess(
      { id: "instructor-user-1", role: "INSTRUCTOR", gymId: "gym-1" }, "workout-private"
    )).rejects.toMatchObject({ statusCode: 404, code: "RESOURCE_NOT_FOUND" });
    expect(mocks.workoutFindFirst).toHaveBeenCalledWith({
      where: {
        id: "workout-private",
        student: { is: { gymId: "gym-1" } },
        instructor: { is: { userId: "instructor-user-1", gymId: "gym-1" } },
      },
      select: { id: true, studentId: true, instructorId: true },
    });
  });

  it("checks student and instructor gym ownership before assessment access", async () => {
    mocks.assessmentFindFirst.mockResolvedValue({ id: "assessment-1", studentId: "student-1" });
    mocks.studentFindFirst.mockResolvedValue({ id: "student-1" });
    await expect(assertAssessmentAccess(
      { id: "admin-1", role: "ADMIN", gymId: "gym-1" }, "assessment-1"
    )).resolves.toMatchObject({ studentId: "student-1" });
    expect(mocks.assessmentFindFirst).toHaveBeenCalledWith({
      where: {
        id: "assessment-1",
        student: { is: { gymId: "gym-1" } },
        instructor: { is: { gymId: "gym-1" } },
      },
      select: { id: true, studentId: true },
    });

    mocks.measurementFindFirst.mockResolvedValue({ assessmentId: "assessment-1" });
    await assertMeasurementAccess({ id: "admin-1", role: "ADMIN", gymId: "gym-1" }, "measurement-1");
    mocks.progressPhotoFindFirst.mockResolvedValue({ assessmentId: "assessment-1" });
    await assertProgressPhotoAccess({ id: "admin-1", role: "ADMIN", gymId: "gym-1" }, "photo-1");
  });
});
