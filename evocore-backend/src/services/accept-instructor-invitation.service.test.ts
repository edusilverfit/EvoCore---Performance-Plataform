import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "crypto";
import { acceptInstructorInvitation } from "./accept-instructor-invitation.service";

const mocks = vi.hoisted(() => ({
  findInvitation: vi.fn(),
  updateInvitation: vi.fn(),
  updateUser: vi.fn(),
  transaction: vi.fn(),
  hashPassword: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    instructorInvitation: {
      findFirst: mocks.findInvitation,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./PasswordService", () => ({
  PasswordService: {
    hash: mocks.hashPassword,
  },
}));

describe("acceptInstructorInvitation", () => {
  const token = "valid-invitation-token";
  const password = "Password123";

  const invitation = {
    id: "invitation-1",
    userId: "user-1",
    tokenHash: createHash("sha256").update(token).digest("hex"),
    usedAt: null,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    user: {
      id: "user-1",
      name: "Professor Teste",
      email: "professor@email.com",
      role: "INSTRUCTOR",
      active: false,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findInvitation.mockResolvedValue(invitation);
    mocks.hashPassword.mockResolvedValue("hashed-password");

    mocks.updateInvitation.mockResolvedValue({ count: 1 });

    mocks.updateUser.mockResolvedValue({
      id: "user-1",
      name: "Professor Teste",
      email: "professor@email.com",
      role: "INSTRUCTOR",
      active: true,
    });

    mocks.transaction.mockImplementation(async (callback) => {
      return callback({
        instructorInvitation: {
          updateMany: mocks.updateInvitation,
        },
        user: {
          update: mocks.updateUser,
        },
      });
    });
  });

  it("activates the instructor account successfully", async () => {
    const result = await acceptInstructorInvitation({
      token,
      password,
    });

    expect(mocks.findInvitation).toHaveBeenCalledWith({
      where: {
        tokenHash: invitation.tokenHash,
        usedAt: null,
        expiresAt: {
          gt: expect.any(Date),
        },
      },
      include: {
        user: true,
      },
    });

    expect(mocks.hashPassword).toHaveBeenCalledWith(password);

    expect(mocks.updateInvitation).toHaveBeenCalledWith({
      where: {
        id: "invitation-1",
        usedAt: null,
        expiresAt: {
          gt: expect.any(Date),
        },
      },
      data: {
        usedAt: expect.any(Date),
      },
    });

    expect(mocks.updateUser).toHaveBeenCalledWith({
      where: {
        id: "user-1",
      },
      data: {
        password: "hashed-password",
        active: true,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
      },
    });

    expect(result.active).toBe(true);
    expect(result.role).toBe("INSTRUCTOR");
  });

  it("rejects an invalid or expired invitation", async () => {
    mocks.findInvitation.mockResolvedValue(null);

    await expect(
      acceptInstructorInvitation({ token, password })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_OR_EXPIRED_INVITATION",
    });

    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects an invitation when the account is already active", async () => {
    mocks.findInvitation.mockResolvedValue({
      ...invitation,
      user: {
        ...invitation.user,
        active: true,
      },
    });

    await expect(
      acceptInstructorInvitation({ token, password })
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "ACCOUNT_ALREADY_ACTIVE",
    });

    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("rejects when the invitation has already been used during the transaction", async () => {
    mocks.updateInvitation.mockResolvedValue({ count: 0 });

    await expect(
      acceptInstructorInvitation({ token, password })
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "INVALID_OR_EXPIRED_INVITATION",
    });

    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it("does not activate the account when the invitation update fails", async () => {
    mocks.updateInvitation.mockRejectedValue(
      new Error("Database error")
    );

    await expect(
      acceptInstructorInvitation({ token, password })
    ).rejects.toThrow("Database error");

    expect(mocks.updateUser).not.toHaveBeenCalled();
  });
});