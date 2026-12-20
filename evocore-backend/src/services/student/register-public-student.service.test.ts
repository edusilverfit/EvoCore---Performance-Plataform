import { beforeEach, describe, expect, it, vi } from "vitest";
import { registerPublicStudentService } from "./register-public-student.service";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  createStudent: vi.fn(),
}));
vi.mock("../../lib/prisma", () => ({ prisma: { gym: { findUnique: mocks.findUnique } } }));
vi.mock("./create-student.service", () => ({ createStudentService: mocks.createStudent }));

describe("registerPublicStudentService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUnique.mockResolvedValue({ id: "gym-123" });
    mocks.createStudent.mockResolvedValue({ user: { id: "student-user" }, qrCode: "qr" });
  });

  it("resolves the gym from its public slug and assigns the student to it", async () => {
    await registerPublicStudentService({
      name: "Ana Silva", email: "ana@example.test", password: "secure-password", gymSlug: "EVO-FITNESS",
    });
    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: { slug: "evo-fitness" }, select: { id: true },
    });
    expect(mocks.createStudent).toHaveBeenCalledWith({
      name: "Ana Silva", email: "ana@example.test", password: "secure-password",
    }, null, "gym-123");
  });

  it("rejects unknown gyms without creating a student", async () => {
    mocks.findUnique.mockResolvedValue(null);
    await expect(registerPublicStudentService({
      name: "Ana Silva", email: "ana@example.test", password: "secure-password", gymSlug: "unknown",
    })).rejects.toMatchObject({ statusCode: 404, code: "GYM_NOT_FOUND" });
    expect(mocks.createStudent).not.toHaveBeenCalled();
  });
});
