import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "crypto";
import { approveInstructorRegistrationRequest } from "./approve-instructor-registration-request.service";

const mocks = vi.hoisted(() => ({
  findRequest: vi.fn(),
  findGym: vi.fn(),
  findUser: vi.fn(),
  createUser: vi.fn(),
  createInstructor: vi.fn(),
  createInvitation: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    instructorRegistrationRequest: {
      findFirst: mocks.findRequest,
    },
    user: {
      findUnique: mocks.findUser,
    },
    $transaction: mocks.transaction,
  },
}));

describe("approveInstructorRegistrationRequest", () => {
  const requestId = "request-1";
  const reviewedById = "admin-1";

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findRequest.mockResolvedValue({
      id: requestId,
      name: "Professor Teste",
      email: " PROFESSOR@EMAIL.COM ",
      specialty: "Musculação",
      status: "PENDING",
    });

    mocks.findUser.mockResolvedValue(null);

    mocks.createUser.mockResolvedValue({
      id: "user-1",
      name: "Professor Teste",
      email: "professor@email.com",
      role: "INSTRUCTOR",
      active: false,
    });

    mocks.createInstructor.mockResolvedValue({
      id: "instructor-1",
      userId: "user-1",
      specialty: "Musculação",
    });

    mocks.createInvitation.mockResolvedValue({
      id: "invitation-1",
    });

    mocks.updateMany.mockResolvedValue({ count: 1 });

    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        user: {
          create: mocks.createUser,
        },
        instructor: {
          create: mocks.createInstructor,
        },
        instructorInvitation: {
          create: mocks.createInvitation,
        },
        instructorRegistrationRequest: {
          updateMany: mocks.updateMany,
        },
      })
    );
  });

  it("creates an inactive instructor account and invitation", async () => {
    const before = Date.now();

    const result = await approveInstructorRegistrationRequest({
      requestId,
      reviewedById,
      gymId: "gym-1",
    });

    const after = Date.now();

    expect(mocks.findRequest).toHaveBeenCalledWith({
      where: { id: requestId, gymId: "gym-1" },
    });

    expect(mocks.findUser).toHaveBeenCalledWith({
      where: { email: "professor@email.com" },
    });

    expect(mocks.createUser).toHaveBeenCalledWith({
      data: {
        name: "Professor Teste",
        email: "professor@email.com",
        password: "",
        role: "INSTRUCTOR",
        active: false,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
      },
    });

    expect(mocks.createInstructor).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        specialty: "Musculação",
        gymId: "gym-1",
      },
    });

    expect(mocks.createInvitation).toHaveBeenCalledTimes(1);

    const invitationData = mocks.createInvitation.mock.calls[0][0].data;

    const expectedHash = createHash("sha256")
      .update(result.invitationToken)
      .digest("hex");

    expect(invitationData.userId).toBe("user-1");
    expect(invitationData.tokenHash).toBe(expectedHash);

    expect(invitationData.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 24 * 60 * 60 * 1000
    );

    expect(invitationData.expiresAt.getTime()).toBeLessThanOrEqual(
      after + 24 * 60 * 60 * 1000
    );

    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: requestId, gymId: "gym-1", status: "PENDING" },
      data: {
        status: "APPROVED",
        reviewedAt: expect.any(Date),
        reviewedById,
      },
    });

    expect(result.user.active).toBe(false);
    expect(result.invitationToken).toHaveLength(64);
    expect(mocks.transaction).toHaveBeenCalledTimes(1);
  });

  it("throws not-found when the request does not exist", async () => {
    mocks.findRequest.mockResolvedValue(null);

    await expect(
      approveInstructorRegistrationRequest({
        requestId,
        reviewedById,
        gymId: "gym-1",
      })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "REQUEST_NOT_FOUND",
    });

    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects requests that have already been reviewed", async () => {
    mocks.findRequest.mockResolvedValue({
      id: requestId,
      status: "APPROVED",
    });

    await expect(
      approveInstructorRegistrationRequest({
        requestId,
        reviewedById,
        gymId: "gym-1",
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "REQUEST_ALREADY_REVIEWED",
    });

    expect(mocks.findUser).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects when the email already belongs to an existing user", async () => {
    mocks.findUser.mockResolvedValue({
      id: "existing-user",
      email: "professor@email.com",
    });

    await expect(
      approveInstructorRegistrationRequest({
        requestId,
        reviewedById,
        gymId: "gym-1",
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "EMAIL_ALREADY_EXISTS",
    });

    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});