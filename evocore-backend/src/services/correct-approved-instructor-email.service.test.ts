import { beforeEach, describe, expect, it, vi } from "vitest";
import { correctApprovedInstructorEmail } from "./correct-approved-instructor-email.service";

const mocks = vi.hoisted(() => ({
  findRequest: vi.fn(),
  findUser: vi.fn(),
  findInstructor: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    instructorRegistrationRequest: { findFirst: mocks.findRequest },
    user: { findUnique: mocks.findUser },
    instructor: { findUnique: mocks.findInstructor },
    $transaction: mocks.transaction,
  },
}));

describe("correctApprovedInstructorEmail tenant isolation", () => {
  const input = {
    requestId: "request-from-gym-a",
    newEmail: "new-instructor@example.test",
    reviewedById: "admin-gym-b",
    gymId: "gym-b",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not expose or modify a request owned by another gym", async () => {
    mocks.findRequest.mockResolvedValue(null);

    await expect(correctApprovedInstructorEmail(input)).rejects.toMatchObject({
      statusCode: 404,
      code: "APPROVED_REQUEST_NOT_FOUND",
    });

    expect(mocks.findRequest).toHaveBeenCalledWith({
      where: { id: input.requestId, gymId: input.gymId },
    });
    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.findInstructor).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("refuses to correct an instructor account belonging to another gym", async () => {
    mocks.findRequest.mockResolvedValue({
      id: input.requestId,
      email: "old-instructor@example.test",
      status: "APPROVED",
    });
    mocks.findUser.mockResolvedValue({
      id: "instructor-user",
      name: "Instructor",
      email: "old-instructor@example.test",
      role: "INSTRUCTOR",
    });
    mocks.findInstructor.mockResolvedValue({ gymId: "gym-a" });

    await expect(correctApprovedInstructorEmail(input)).rejects.toMatchObject({
      statusCode: 404,
      code: "INSTRUCTOR_NOT_FOUND",
    });

    expect(mocks.findInstructor).toHaveBeenCalledWith({
      where: { userId: "instructor-user" },
      select: { gymId: true },
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
