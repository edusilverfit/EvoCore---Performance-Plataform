import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  studentFindFirst: vi.fn(),
  instructorFindUnique: vi.fn(),
  workoutFindFirst: vi.fn(),
  assessmentFindUnique: vi.fn(),
  measurementFindUnique: vi.fn(),
  progressPhotoFindUnique: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    student: { findFirst: mocks.studentFindFirst },
    instructor: { findUnique: mocks.instructorFindUnique },
    workout: { findFirst: mocks.workoutFindFirst },
    physicalAssessment: { findUnique: mocks.assessmentFindUnique },
    bodyMeasurement: { findUnique: mocks.measurementFindUnique },
    progressPhoto: { findUnique: mocks.progressPhotoFindUnique },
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

describe("instructor resource access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds a student scope from workout, assessment, and appointment ownership", () => {
    expect(instructorStudentScope("instructor-user-1")).toEqual({
      OR: [
        { workouts: { some: { instructor: { is: { userId: "instructor-user-1" } } } } },
        { assessments: { some: { instructor: { is: { userId: "instructor-user-1" } } } } },
        { appointments: { some: { instructor: { is: { userId: "instructor-user-1" } } } } },
      ],
    });
  });

  it("does not query ownership for administrators", async () => {
    await expect(
      assertStudentAccess({ id: "admin-1", role: "ADMIN" }, "student-1")
    ).resolves.toBeUndefined();

    expect(mocks.studentFindFirst).not.toHaveBeenCalled();
  });

  it("allows an instructor to access a student assigned through an existing relationship", async () => {
    mocks.studentFindFirst.mockResolvedValue({ id: "student-1" });

    await expect(
      assertStudentAccess({ id: "instructor-user-1", role: "INSTRUCTOR" }, "student-1")
    ).resolves.toBeUndefined();

    expect(mocks.studentFindFirst).toHaveBeenCalledWith({
      where: {
        id: "student-1",
        active: true,
        user: { is: { active: true } },
        ...instructorStudentScope("instructor-user-1"),
      },
      select: { id: true },
    });
  });

  it("hides students that are not assigned to the instructor", async () => {
    mocks.studentFindFirst.mockResolvedValue(null);

    await expect(
      assertStudentAccess({ id: "instructor-user-1", role: "INSTRUCTOR" }, "student-2")
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "RESOURCE_NOT_FOUND",
    });
  });

  it("resolves an instructor profile from the authenticated user", async () => {
    mocks.instructorFindUnique.mockResolvedValue({ id: "instructor-1" });

    await expect(getInstructorId("instructor-user-1")).resolves.toBe("instructor-1");
    expect(mocks.instructorFindUnique).toHaveBeenCalledWith({
      where: { userId: "instructor-user-1" },
      select: { id: true },
    });
  });

  it("restricts workouts to the authenticated instructor", async () => {
    mocks.workoutFindFirst.mockResolvedValue({
      id: "workout-1",
      studentId: "student-1",
      instructorId: "instructor-1",
    });

    await assertWorkoutAccess(
      { id: "instructor-user-1", role: "INSTRUCTOR" },
      "workout-1"
    );

    expect(mocks.workoutFindFirst).toHaveBeenCalledWith({
      where: {
        id: "workout-1",
        instructor: { is: { userId: "instructor-user-1" } },
      },
      select: { id: true, studentId: true, instructorId: true },
    });
  });

  it("rejects another instructor's workout", async () => {
    mocks.workoutFindFirst.mockResolvedValue(null);

    await expect(
      assertWorkoutAccess(
        { id: "instructor-user-1", role: "INSTRUCTOR" },
        "workout-private"
      )
    ).rejects.toMatchObject({ statusCode: 404, code: "RESOURCE_NOT_FOUND" });
  });

  it("checks student ownership before allowing assessment, measurement, or photo access", async () => {
    mocks.assessmentFindUnique.mockResolvedValue({
      id: "assessment-1",
      studentId: "student-1",
    });
    mocks.studentFindFirst.mockResolvedValue({ id: "student-1" });

    await expect(
      assertAssessmentAccess(
        { id: "instructor-user-1", role: "INSTRUCTOR" },
        "assessment-1"
      )
    ).resolves.toMatchObject({ studentId: "student-1" });

    mocks.measurementFindUnique.mockResolvedValue({ assessmentId: "assessment-1" });
    await expect(
      assertMeasurementAccess(
        { id: "instructor-user-1", role: "INSTRUCTOR" },
        "measurement-1"
      )
    ).resolves.toBeUndefined();

    mocks.progressPhotoFindUnique.mockResolvedValue({ assessmentId: "assessment-1" });
    await expect(
      assertProgressPhotoAccess(
        { id: "instructor-user-1", role: "INSTRUCTOR" },
        "photo-1"
      )
    ).resolves.toBeUndefined();

    expect(mocks.studentFindFirst).toHaveBeenCalledTimes(3);
  });
});
