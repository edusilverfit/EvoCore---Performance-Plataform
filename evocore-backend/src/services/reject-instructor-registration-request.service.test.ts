import { beforeEach, describe, expect, it, vi } from "vitest";
import { rejectInstructorRegistrationRequest } from "./reject-instructor-registration-request.service";

const mocks = vi.hoisted(() => ({
  findRequest: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    instructorRegistrationRequest: {
      findFirst: mocks.findRequest,
      findUnique: mocks.findRequest,
      updateMany: mocks.updateMany,
    },
  },
}));

describe("rejectInstructorRegistrationRequest", () => {
  const requestId = "request-1";
  const reviewedById = "admin-1";
  const gymId = "gym-a";

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findRequest
      .mockResolvedValueOnce({
        id: requestId,
        gymId,
        status: "PENDING",
      })
      .mockResolvedValueOnce({
        id: requestId,
        name: "Professor Teste",
        email: "professor@email.com",
        specialty: "Musculação",
        status: "REJECTED",
        reviewedAt: new Date(),
      });

    mocks.updateMany.mockResolvedValue({
      count: 1,
    });
  });

  it("rejects a pending registration request", async () => {
    const result = await rejectInstructorRegistrationRequest({
      requestId,
      reviewedById,
      gymId,
    });

    expect(mocks.findRequest).toHaveBeenNthCalledWith(1, {
      where: { id: requestId, gymId },
      select: { id: true, status: true },
    });

    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: {
        id: requestId,
        gymId,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        reviewedAt: expect.any(Date),
        reviewedById,
      },
    });

    expect(mocks.findRequest).toHaveBeenNthCalledWith(2, {
      where: { id: requestId },
      select: {
        id: true,
        name: true,
        email: true,
        specialty: true,
        status: true,
        reviewedAt: true,
      },
    });

    expect(result?.status).toBe("REJECTED");
  });

  it("throws not-found when the request does not exist", async () => {
    mocks.findRequest.mockReset();
    mocks.findRequest.mockResolvedValue(null);

    await expect(
      rejectInstructorRegistrationRequest({
        requestId,
        reviewedById,
        gymId,
      })
    ).rejects.toMatchObject({
      statusCode: 404,
      code: "REQUEST_NOT_FOUND",
    });

    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("rejects requests that have already been reviewed", async () => {
    mocks.findRequest.mockReset();
    mocks.findRequest.mockResolvedValue({
      id: requestId,
      status: "APPROVED",
    });

    await expect(
      rejectInstructorRegistrationRequest({
        requestId,
        reviewedById,
        gymId,
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "REQUEST_ALREADY_REVIEWED",
    });

    expect(mocks.updateMany).not.toHaveBeenCalled();
  });

  it("prevents rejection when another operation already reviewed the request", async () => {
    mocks.updateMany.mockResolvedValue({
      count: 0,
    });

    await expect(
      rejectInstructorRegistrationRequest({
        requestId,
        reviewedById,
        gymId,
      })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "REQUEST_ALREADY_REVIEWED",
    });

    expect(mocks.updateMany).toHaveBeenCalledTimes(1);
    expect(mocks.findRequest).toHaveBeenCalledTimes(1);
  });
});