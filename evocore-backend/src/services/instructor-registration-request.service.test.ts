import { beforeEach, describe, expect, it, vi } from "vitest";
import { createInstructorRegistrationRequest } from "./instructor-registration-request.service";

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  findGym: vi.fn(),
  findRequest: vi.fn(),
  createRequest: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUser,
    },
    gym: { findUnique: mocks.findGym },
    instructorRegistrationRequest: {
      findFirst: mocks.findRequest,
      create: mocks.createRequest,
    },
  },
}));

describe("createInstructorRegistrationRequest", () => {
  const requestData = {
    name: "  Professor Teste  ",
    email: " PROFESSOR@EMAIL.COM ",
    specialty: "  Musculação  ",
    gymSlug: "studio-demo",
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findUser.mockResolvedValue(null);
    mocks.findGym.mockResolvedValue({ id: "gym-1" });
    mocks.findRequest.mockResolvedValue(null);

    mocks.createRequest.mockResolvedValue({
      id: "request-1",
      name: "Professor Teste",
      email: "professor@email.com",
      specialty: "Musculação",
      status: "PENDING",
      createdAt: new Date(),
    });
  });

  it("creates a registration request with normalized data", async () => {
    const result = await createInstructorRegistrationRequest(requestData);

    expect(mocks.findGym).toHaveBeenCalledWith({ where: { slug: "studio-demo" }, select: { id: true } });

    expect(mocks.findUser).toHaveBeenCalledWith({
      where: { email: "professor@email.com" },
    });

    expect(mocks.findRequest).toHaveBeenCalledWith({
      where: {
        email: "professor@email.com",
        gymId: "gym-1",
        status: "PENDING",
      },
    });

    expect(mocks.createRequest).toHaveBeenCalledWith({
      data: {
        name: "Professor Teste",
        email: "professor@email.com",
        specialty: "Musculação",
        gymId: "gym-1",
      },
      select: {
        id: true,
        name: true,
        email: true,
        specialty: true,
        status: true,
        createdAt: true,
      },
    });

    expect(result.email).toBe("professor@email.com");
    expect(result.status).toBe("PENDING");
  });

  it("rejects when the email already belongs to a user", async () => {
    mocks.findUser.mockResolvedValue({
      id: "user-1",
      email: "professor@email.com",
    });

    await expect(
      createInstructorRegistrationRequest(requestData)
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "EMAIL_ALREADY_EXISTS",
    });

    expect(mocks.findRequest).not.toHaveBeenCalled();
    expect(mocks.createRequest).not.toHaveBeenCalled();
  });

  it("rejects when a pending request already exists", async () => {
    mocks.findRequest.mockResolvedValue({
      id: "existing-request",
      email: "professor@email.com",
      status: "PENDING",
    });

    await expect(
      createInstructorRegistrationRequest(requestData)
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "REQUEST_ALREADY_EXISTS",
    });

    expect(mocks.createRequest).not.toHaveBeenCalled();
  });

  it("allows a new request when a previous request is not pending", async () => {
    mocks.findRequest.mockResolvedValue(null);

    const result = await createInstructorRegistrationRequest(requestData);

    expect(mocks.createRequest).toHaveBeenCalledTimes(1);
    expect(result.status).toBe("PENDING");
  });
});