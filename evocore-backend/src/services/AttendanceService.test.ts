import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { AttendanceService } from "./AttendanceService";

const mocks = vi.hoisted(() => ({
  findTodayAttendance: vi.fn(),
  createAttendance: vi.fn(),
  findById: vi.fn(),
  findByQrCodeTokenHash: vi.fn(),
  assertStudentAccess: vi.fn(),
}));

vi.mock("../repositories/AttendanceRepository", () => ({
  AttendanceRepository: class {
    findTodayAttendance = mocks.findTodayAttendance;
    create = mocks.createAttendance;
  },
}));

vi.mock("../repositories/StudentRepository", () => ({
  StudentRepository: class {
    findById = mocks.findById;
    findByQrCodeTokenHash = mocks.findByQrCodeTokenHash;
  },
}));

vi.mock("../authorization/resource-access", () => ({
  assertStudentAccess: mocks.assertStudentAccess,
}));

const actor = { id: "admin-1", role: "ADMIN" as const, gymId: "gym-1" };
const token = "known-qr-token";
const tokenHash = createHash("sha256").update(token).digest("hex");

function makeStudent(overrides: Record<string, unknown> = {}) {
  const now = Date.now();

  return {
    id: "student-1",
    active: true,
    user: {
      id: "user-1",
      name: "Ana",
      email: "ana@example.test",
      active: true,
    },
    enrollments: [
      {
        status: "ACTIVE",
        startDate: new Date(now - 24 * 60 * 60 * 1000),
        endDate: new Date(now + 24 * 60 * 60 * 1000),
      },
    ],
    payments: [],
    ...overrides,
  };
}

describe("AttendanceService QR check-in", () => {
  let service: AttendanceService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AttendanceService();
    mocks.assertStudentAccess.mockResolvedValue(undefined);
    mocks.findByQrCodeTokenHash.mockResolvedValue(makeStudent());
    mocks.findTodayAttendance.mockResolvedValue(null);
    mocks.createAttendance.mockResolvedValue({
      id: "attendance-1",
      studentId: "student-1",
    });
  });

  it.each(["", "   "])("rejects an empty QR token (%j)", async (invalidToken) => {
    await expect(
      service.checkInWithQrCode(invalidToken, actor)
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(mocks.findByQrCodeTokenHash).not.toHaveBeenCalled();
  });

  it("hashes the trimmed QR token before looking up the student", async () => {
    await service.checkInWithQrCode(`  ${token}  `, actor);

    expect(mocks.findByQrCodeTokenHash).toHaveBeenCalledWith(tokenHash, "gym-1");
  });

  it("rejects a QR token that does not belong to a student", async () => {
    mocks.findByQrCodeTokenHash.mockResolvedValue(null);

    await expect(
      service.checkInWithQrCode(token, actor)
    ).rejects.toMatchObject({ statusCode: 404 });

    expect(mocks.assertStudentAccess).not.toHaveBeenCalled();
    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });

  it("authorizes the actor, creates the attendance and returns minimal student data", async () => {
    const result = await service.checkInWithQrCode(token, actor);

    expect(mocks.assertStudentAccess).toHaveBeenCalledWith(actor, "student-1");
    expect(mocks.createAttendance).toHaveBeenCalledWith("student-1", "gym-1");
    expect(result).toEqual({
      attendance: { id: "attendance-1", studentId: "student-1" },
      student: {
        id: "student-1",
        name: "Ana",
        email: "ana@example.test",
      },
    });
  });

  it.each([
    ["student inactive", { active: false }],
    ["user inactive", { user: { id: "user-1", name: "Ana", email: "ana@example.test", active: false } }],
  ])("blocks check-in when %s", async (_label, overrides) => {
    mocks.findByQrCodeTokenHash.mockResolvedValue(makeStudent(overrides));

    await expect(
      service.checkInWithQrCode(token, actor)
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });

  it.each([
    ["missing enrollment", []],
    ["future enrollment", [{ status: "ACTIVE", startDate: new Date(Date.now() + 86400000), endDate: new Date(Date.now() + 172800000) }]],
    ["expired enrollment", [{ status: "ACTIVE", startDate: new Date(Date.now() - 172800000), endDate: new Date(Date.now() - 86400000) }]],
    ["non-active enrollment", [{ status: "PENDING", startDate: new Date(Date.now() - 86400000), endDate: new Date(Date.now() + 86400000) }]],
  ])("blocks check-in for %s", async (_label, enrollments) => {
    mocks.findByQrCodeTokenHash.mockResolvedValue(makeStudent({ enrollments }));

    await expect(
      service.checkInWithQrCode(token, actor)
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });

  it("blocks a payment pending past its due date", async () => {
    mocks.findByQrCodeTokenHash.mockResolvedValue(
      makeStudent({
        payments: [{ status: "PENDING", dueDate: new Date(Date.now() - 86400000) }],
      })
    );

    await expect(
      service.checkInWithQrCode(token, actor)
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });

  it("blocks an overdue payment past its due date", async () => {
    mocks.findByQrCodeTokenHash.mockResolvedValue(
      makeStudent({
        payments: [{ status: "OVERDUE", dueDate: new Date(Date.now() - 86400000) }],
      })
    );

    await expect(
      service.checkInWithQrCode(token, actor)
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });

  it("allows check-in when the repository returns no overdue pending installments", async () => {
    // StudentRepository filters out PAID installments and PENDING installments
    // whose due date is still in the future; only blocking payments are returned.
    mocks.findByQrCodeTokenHash.mockResolvedValue(makeStudent({ payments: [] }));

    await expect(service.checkInWithQrCode(token, actor)).resolves.toMatchObject({
      attendance: { id: "attendance-1" },
    });
    expect(mocks.createAttendance).toHaveBeenCalledWith("student-1", "gym-1");
  });

  it("propagates duplicate check-in conflicts from the tenant-scoped repository", async () => {
    mocks.createAttendance.mockRejectedValue(
      Object.assign(new Error("Aluno já realizou check-in hoje."), { statusCode: 409 })
    );

    await expect(service.checkInWithQrCode(token, actor)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("does not create attendance when the actor is outside the allowed scope", async () => {
    mocks.assertStudentAccess.mockRejectedValue(
      Object.assign(new Error("Acesso negado."), { statusCode: 403 })
    );

    await expect(
      service.checkInWithQrCode(token, actor)
    ).rejects.toMatchObject({ statusCode: 403 });

    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });
});

describe("AttendanceService direct check-in", () => {
  let service: AttendanceService;

  beforeEach(() => {
    vi.clearAllMocks();
    service = new AttendanceService();
    mocks.assertStudentAccess.mockResolvedValue(undefined);
    mocks.findById.mockResolvedValue(makeStudent());
    mocks.findTodayAttendance.mockResolvedValue(null);
    mocks.createAttendance.mockResolvedValue({ id: "attendance-1" });
  });

  it("checks student scope and creates attendance for a valid student", async () => {
    await expect(service.checkIn("student-1", actor)).resolves.toEqual({
      id: "attendance-1",
    });

    expect(mocks.assertStudentAccess).toHaveBeenCalledWith(actor, "student-1");
    expect(mocks.findById).toHaveBeenCalledWith("student-1", "gym-1");
    expect(mocks.createAttendance).toHaveBeenCalledWith("student-1", "gym-1");
  });

  it("fails closed when the actor has no gym context", async () => {
    await expect(service.checkIn("student-1", { id: "admin-1", role: "ADMIN" })).rejects.toMatchObject({ statusCode: 403 });
    expect(mocks.findById).not.toHaveBeenCalled();
    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });

  it("returns not found when the student does not exist", async () => {
    mocks.findById.mockResolvedValue(null);

    await expect(
      service.checkIn("missing-student", actor)
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(mocks.createAttendance).not.toHaveBeenCalled();
  });
});
