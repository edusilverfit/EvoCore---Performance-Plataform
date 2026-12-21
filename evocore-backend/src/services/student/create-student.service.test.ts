import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStudentService } from "./create-student.service";

const mocks = vi.hoisted(() => ({
  findUserByEmail: vi.fn(),
  transaction: vi.fn(),
  createUser: vi.fn(),
  createStudent: vi.fn(),
  createAuditLog: vi.fn(),
  hashPassword: vi.fn(),
}));

vi.mock("../../lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUserByEmail,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("bcrypt", () => ({
  default: {
    hash: mocks.hashPassword,
  },
}));

describe("createStudentService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findUserByEmail.mockResolvedValue(null);
    mocks.hashPassword.mockResolvedValue("hashed-password");
    mocks.createUser.mockResolvedValue({
      id: "user-1",
      name: "Ana",
      email: "ana@example.test",
      role: "STUDENT",
    });
    mocks.createStudent.mockResolvedValue({
      id: "student-1",
      userId: "user-1",
      phone: "555-0101",
    });
    mocks.createAuditLog.mockResolvedValue({ id: "audit-1" });
    mocks.transaction.mockImplementation(async (callback) =>
      callback({
        user: { create: mocks.createUser },
        student: { create: mocks.createStudent },
        auditLog: { create: mocks.createAuditLog },
      })
    );
  });

  it("creates the account and student in one transaction with a normalized email and hashed QR token", async () => {
    const result = await createStudentService(
      {
        name: "Ana",
        email: "ANA@EXAMPLE.TEST",
        password: "plain-password",
        phone: "555-0101",
        birthDate: "2000-01-02",
        address: "Rua A",
      },
      "actor-1"
    );

    expect(mocks.findUserByEmail).toHaveBeenCalledWith({
      where: { email: "ana@example.test" },
    });
    expect(mocks.hashPassword).toHaveBeenCalledWith("plain-password", 10);
    expect(mocks.createUser).toHaveBeenCalledWith({
      data: {
        name: "Ana",
        email: "ana@example.test",
        password: "hashed-password",
        role: "STUDENT",
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });
    expect(mocks.createStudent).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        phone: "555-0101",
        birthDate: new Date("2000-01-02"),
        address: "Rua A",
        qrCodeTokenHash: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
      select: {
        id: true,
        userId: true,
        phone: true,
        birthDate: true,
        address: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        gymId: true,
      },
    });
    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: {
        actorId: "actor-1",
        action: "STUDENT_CREATED",
        entityType: "STUDENT",
        entityId: "student-1",
        metadata: {
          fields: ["name", "email", "phone", "birthDate", "address"],
          source: "ADMIN",
        },
      },
    });
    expect(result.student.id).toBe("student-1");
    expect(result.qrCode).toBeTruthy();
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });

  it("records self-registration with no acting user", async () => {
    await createStudentService(
      {
        name: "Ana",
        email: "ana@example.test",
        password: "plain-password",
      },
      null
    );

    expect(mocks.createAuditLog).toHaveBeenCalledWith({
      data: {
        actorId: null,
        action: "STUDENT_CREATED",
        entityType: "STUDENT",
        entityId: "student-1",
        metadata: {
          fields: ["name", "email"],
          source: "SELF_REGISTRATION",
        },
      },
    });
  });

  it("rejects an existing email without starting a transaction", async () => {
    mocks.findUserByEmail.mockResolvedValue({ id: "existing-user" });

    await expect(
      createStudentService(
        {
          name: "Ana",
          email: "ana@example.test",
          password: "plain-password",
        },
        "actor-1"
      )
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "EMAIL_ALREADY_EXISTS",
    });

    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.createAuditLog).not.toHaveBeenCalled();
  });
});
