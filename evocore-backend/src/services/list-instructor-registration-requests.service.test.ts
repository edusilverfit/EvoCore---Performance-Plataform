import { beforeEach, describe, expect, it, vi } from "vitest";
import { listInstructorRegistrationRequests } from "./list-instructor-registration-requests.service";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    instructorRegistrationRequest: {
      findMany: mocks.findMany,
    },
  },
}));

describe("listInstructorRegistrationRequests", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findMany.mockResolvedValue([
      {
        id: "request-1",
        name: "Professor Teste",
        email: "professor@email.com",
        specialty: "Musculação",
        status: "PENDING",
        createdAt: new Date("2026-12-10T10:00:00Z"),
        reviewedAt: null,
        reviewedBy: null,
      },
    ]);
  });

  it("lists registration requests ordered by newest first", async () => {
    const result = await listInstructorRegistrationRequests("gym-1");

    expect(mocks.findMany).toHaveBeenCalledWith({
      where: { gymId: "gym-1" },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        name: true,
        email: true,
        specialty: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
        reviewedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("Professor Teste");
  });

  it("returns an empty list when there are no requests", async () => {
    mocks.findMany.mockResolvedValue([]);

    const result = await listInstructorRegistrationRequests("gym-1");

    expect(result).toEqual([]);
    expect(mocks.findMany).toHaveBeenCalledTimes(1);
  });

  it("returns the reviewer information when a request has been reviewed", async () => {
    mocks.findMany.mockResolvedValue([
      {
        id: "request-2",
        name: "Professor Aprovado",
        email: "aprovado@email.com",
        specialty: "Musculação",
        status: "APPROVED",
        createdAt: new Date(),
        reviewedAt: new Date(),
        reviewedBy: {
          id: "admin-1",
          name: "Administrador",
          email: "admin@email.com",
        },
      },
    ]);

    const result = await listInstructorRegistrationRequests("gym-1");

    expect(result[0].reviewedBy).toEqual({
      id: "admin-1",
      name: "Administrador",
      email: "admin@email.com",
    });
  });

  it("propagates database errors", async () => {
    mocks.findMany.mockRejectedValue(new Error("Database error"));

    await expect(
      listInstructorRegistrationRequests("gym-1")
    ).rejects.toThrow("Database error");
  });
});