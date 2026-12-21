import { beforeEach, describe, expect, it, vi } from "vitest";
import { listStudentsService } from "./list-students.service";
import { getStudentService } from "./get-student.service";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    student: {
      findMany: mocks.findMany,
      findUnique: mocks.findUnique,
    },
  },
}));

describe("student response data minimization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findMany.mockResolvedValue([]);
    mocks.findUnique.mockResolvedValue({ id: "student-1" });
  });

  it("excludes the QR token hash and password hash from student listings", async () => {
    await listStudentsService("gym-1");

    expect(mocks.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { gymId: "gym-1" },
        select: expect.objectContaining({
          id: true,
          user: {
            select: expect.objectContaining({
              id: true,
              name: true,
              email: true,
            }),
          },
        }),
      })
    );

    const selection = mocks.findMany.mock.calls[0][0].select;
    expect(selection).not.toHaveProperty("qrCodeTokenHash");
    expect(selection.user.select).not.toHaveProperty("password");
  });

  it("excludes the QR token hash and password hash from student details", async () => {
    await getStudentService("student-1", "gym-1");

    expect(mocks.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "student-1", gymId: "gym-1" },
        select: expect.objectContaining({
          id: true,
          payments: expect.any(Object),
          enrollments: expect.any(Object),
        }),
      })
    );

    const selection = mocks.findUnique.mock.calls[0][0].select;
    expect(selection).not.toHaveProperty("qrCodeTokenHash");
    expect(selection.user.select).not.toHaveProperty("password");
  });
});
