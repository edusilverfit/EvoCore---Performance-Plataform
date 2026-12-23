import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "crypto";
import { resendInstructorInvitation } from "./resend-instructor-invitation.service";

const mocks = vi.hoisted(() => ({
  findRequest: vi.fn(),
  findUser: vi.fn(),
  findInstructor: vi.fn(),
  upsertInvitation: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    instructorRegistrationRequest: {
      findFirst: mocks.findRequest,
    },
    user: {
      findUnique: mocks.findUser,
    },
    instructor: { findUnique: mocks.findInstructor },
    instructorInvitation: {
      upsert: mocks.upsertInvitation,
    },
  },
}));

describe("resendInstructorInvitation", () => {
  const requestId = "request-1";

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findRequest.mockResolvedValue({
      id: requestId,
      name: "Professor Teste",
      email: "professor@email.com",
      status: "APPROVED",
    });

    mocks.findInstructor.mockResolvedValue({ gymId: "gym-1" });
    mocks.findUser.mockResolvedValue({
      id: "user-1",
      name: "Professor Teste",
      email: "professor@email.com",
      role: "INSTRUCTOR",
      active: false,
    });

    mocks.upsertInvitation.mockResolvedValue({
      id: "invitation-1",
    });
  });

  it("generates a new invitation for an approved inactive instructor", async () => {
    const before = Date.now();

    const result = await resendInstructorInvitation({
      requestId,
      gymId: "gym-1",
    });

    const after = Date.now();

    expect(mocks.findRequest).toHaveBeenCalledWith({
      where: { id: requestId, gymId: "gym-1" },
    });

    expect(mocks.findUser).toHaveBeenCalledWith({
      where: { email: "professor@email.com" },
    });

    expect(mocks.upsertInvitation).toHaveBeenCalledTimes(1);

    const upsertData = mocks.upsertInvitation.mock.calls[0][0];

    const expectedHash = createHash("sha256")
      .update(result.invitationToken)
      .digest("hex");

    expect(upsertData.where).toEqual({
      userId: "user-1",
    });

    expect(upsertData.create.tokenHash).toBe(expectedHash);

    expect(upsertData.update).toEqual({
      tokenHash: expectedHash,
      expiresAt: expect.any(Date),
      usedAt: null,
    });

    expect(result.user.email).toBe("professor@email.com");
    expect(result.invitationToken).toHaveLength(64);

    expect(result.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 24 * 60 * 60 * 1000
    );

    expect(result.expiresAt.getTime()).toBeLessThanOrEqual(
      after + 24 * 60 * 60 * 1000
    );
  });

  it("throws not-found when the request does not exist", async () => {
    mocks.findRequest.mockResolvedValue(null);

    await expect(
      resendInstructorInvitation({ requestId, gymId: "gym-1" })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "APPROVED_REQUEST_NOT_FOUND",
    });

    expect(mocks.findUser).not.toHaveBeenCalled();
  });

  it("rejects requests that have not been approved", async () => {
    mocks.findRequest.mockResolvedValue({
      id: requestId,
      email: "professor@email.com",
      status: "PENDING",
    });

    await expect(
      resendInstructorInvitation({ requestId, gymId: "gym-1" })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "APPROVED_REQUEST_NOT_FOUND",
    });

    expect(mocks.findUser).not.toHaveBeenCalled();
  });

  it("throws not-found when the instructor account does not exist", async () => {
    mocks.findUser.mockResolvedValue(null);

    await expect(
      resendInstructorInvitation({ requestId, gymId: "gym-1" })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "INSTRUCTOR_NOT_FOUND",
    });

    expect(mocks.upsertInvitation).not.toHaveBeenCalled();
  });

  it("rejects users who are not instructors", async () => {
    mocks.findUser.mockResolvedValue({
      id: "user-1",
      role: "STUDENT",
      active: false,
    });

    await expect(
      resendInstructorInvitation({ requestId, gymId: "gym-1" })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "INSTRUCTOR_NOT_FOUND",
    });

    expect(mocks.upsertInvitation).not.toHaveBeenCalled();
  });

  it("does not resend invitations to already active accounts", async () => {
    mocks.findUser.mockResolvedValue({
      id: "user-1",
      name: "Professor Teste",
      email: "professor@email.com",
      role: "INSTRUCTOR",
      active: true,
    });

    await expect(
      resendInstructorInvitation({ requestId, gymId: "gym-1" })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "ACCOUNT_ALREADY_ACTIVE",
    });

    expect(mocks.upsertInvitation).not.toHaveBeenCalled();
  });
});