import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUser: vi.fn(),
  findResetToken: vi.fn(),
  updateResetTokens: vi.fn(),
  createResetToken: vi.fn(),
  updateUser: vi.fn(),
  revokeSessions: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(),
  hashPassword: vi.fn(),
}));

vi.mock("../lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUser,
      update: mocks.updateUser,
    },
    passwordResetToken: {
      findUnique: mocks.findResetToken,
      updateMany: mocks.updateResetTokens,
      create: mocks.createResetToken,
    },
    userSession: {
      updateMany: mocks.revokeSessions,
    },
    $transaction: mocks.transaction,
  },
}));

vi.mock("./EmailService", () => ({
  EmailService: { send: mocks.sendEmail },
}));

vi.mock("./PasswordService", () => ({
  PasswordService: { hash: mocks.hashPassword },
}));

import { PasswordRecoveryService } from "./PasswordRecoveryService";

describe("PasswordRecoveryService", () => {
  const activeUser = {
    id: "user-1",
    email: "person@example.test",
    active: true,
  };

  const resetToken = "a".repeat(64);
  const tokenHash = createHash("sha256").update(resetToken).digest("hex");

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PASSWORD_RESET_URL", "https://app.example.test/reset-password");
    vi.stubEnv("NODE_ENV", "test");

    mocks.findUser.mockResolvedValue(activeUser);
    mocks.findResetToken.mockResolvedValue({
      id: "reset-1",
      userId: "user-1",
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      usedAt: null,
      user: { active: true },
    });
    mocks.updateResetTokens.mockResolvedValue({ count: 1 });
    mocks.createResetToken.mockResolvedValue({ id: "reset-created" });
    mocks.updateUser.mockResolvedValue({ count: 1 });
    mocks.revokeSessions.mockResolvedValue({ count: 2 });
    mocks.sendEmail.mockResolvedValue({ id: "email-1" });
    mocks.hashPassword.mockResolvedValue("bcrypt-hash");

    mocks.transaction.mockImplementation(async (callback: (tx: unknown) => Promise<unknown>) =>
      callback({
        passwordResetToken: {
          updateMany: mocks.updateResetTokens,
          create: mocks.createResetToken,
        },
        user: { updateMany: mocks.updateUser },
        userSession: { updateMany: mocks.revokeSessions },
      })
    );
  });

  it("returns without creating tokens or sending mail for an unknown address", async () => {
    mocks.findUser.mockResolvedValue(null);

    await expect(
      PasswordRecoveryService.requestPasswordReset("missing@example.test")
    ).resolves.toBeUndefined();

    expect(mocks.findUser).toHaveBeenCalledWith({
      where: { email: "missing@example.test" },
      select: { id: true, email: true, active: true },
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("stores only a token hash and emails a 30-minute reset link", async () => {
    const before = Date.now();

    await PasswordRecoveryService.requestPasswordReset(" PERSON@EXAMPLE.TEST ");

    expect(mocks.findUser).toHaveBeenCalledWith({
      where: { email: "person@example.test" },
      select: { id: true, email: true, active: true },
    });
    expect(mocks.updateResetTokens).toHaveBeenCalledWith({
      where: { userId: "user-1", usedAt: null },
      data: { usedAt: expect.any(Date) },
    });

    const createArgs = mocks.createResetToken.mock.calls[0][0];
    expect(createArgs.data.userId).toBe("user-1");
    expect(createArgs.data.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(createArgs.data.tokenHash).not.toBe(resetToken);
    expect(createArgs.data.expiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 30 * 60 * 1000
    );
    expect(createArgs.data.expiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 30 * 60 * 1000
    );

    const email = mocks.sendEmail.mock.calls[0][0];
    const link = new URL(email.text.match(/https:\/\/[^\s]+/)[0]);
    const issuedToken = link.searchParams.get("token");
    expect(issuedToken).toMatch(/^[a-f0-9]{64}$/);
    expect(createArgs.data.tokenHash).toBe(
      createHash("sha256").update(issuedToken!).digest("hex")
    );
    expect(email.to).toBe("person@example.test");
    expect(email.subject).toContain("EvoCore");
    expect(email.html).toContain(issuedToken!);
    expect(mocks.sendEmail).toHaveBeenCalledOnce();
  });

  it("does not issue reset links to inactive accounts", async () => {
    mocks.findUser.mockResolvedValue({ ...activeUser, active: false });

    await PasswordRecoveryService.requestPasswordReset(activeUser.email);

    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.sendEmail).not.toHaveBeenCalled();
  });

  it("invalidates the newly created token when email delivery fails", async () => {
    mocks.sendEmail.mockRejectedValue(new Error("mail provider unavailable"));
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      PasswordRecoveryService.requestPasswordReset(activeUser.email)
    ).resolves.toBeUndefined();

    expect(mocks.updateResetTokens).toHaveBeenLastCalledWith({
      where: { id: "reset-created", usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
    expect(consoleSpy).toHaveBeenCalledWith("[PASSWORD_RESET_EMAIL_FAILED]");
    consoleSpy.mockRestore();
  });

  it("rejects unknown, expired, consumed, or inactive-account tokens", async () => {
    mocks.findResetToken.mockResolvedValue(null);
    await expect(
      PasswordRecoveryService.resetPassword(resetToken, "new-password-123")
    ).rejects.toMatchObject({ statusCode: 400, code: "PASSWORD_RESET_TOKEN_INVALID" });

    mocks.findResetToken.mockResolvedValue({
      id: "reset-1",
      userId: "user-1",
      expiresAt: new Date(Date.now() - 1),
      usedAt: null,
      user: { active: true },
    });
    await expect(
      PasswordRecoveryService.resetPassword(resetToken, "new-password-123")
    ).rejects.toMatchObject({ code: "PASSWORD_RESET_TOKEN_INVALID" });

    mocks.findResetToken.mockResolvedValue({
      id: "reset-1",
      userId: "user-1",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: new Date(),
      user: { active: true },
    });
    await expect(
      PasswordRecoveryService.resetPassword(resetToken, "new-password-123")
    ).rejects.toMatchObject({ code: "PASSWORD_RESET_TOKEN_INVALID" });

    mocks.findResetToken.mockResolvedValue({
      id: "reset-1",
      userId: "user-1",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
      user: { active: false },
    });
    await expect(
      PasswordRecoveryService.resetPassword(resetToken, "new-password-123")
    ).rejects.toMatchObject({ code: "PASSWORD_RESET_TOKEN_INVALID" });

    expect(mocks.hashPassword).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("consumes the token once, updates the password, and revokes all sessions atomically", async () => {
    await PasswordRecoveryService.resetPassword(resetToken, "new-password-123");

    expect(mocks.findResetToken).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tokenHash },
        select: expect.objectContaining({
          id: true,
          userId: true,
          expiresAt: true,
          usedAt: true,
        }),
      })
    );
    expect(mocks.hashPassword).toHaveBeenCalledWith("new-password-123");
    expect(mocks.updateResetTokens).toHaveBeenCalledWith({
      where: {
        id: "reset-1",
        tokenHash,
        userId: "user-1",
        usedAt: null,
        expiresAt: { gt: expect.any(Date) },
      },
      data: { usedAt: expect.any(Date) },
    });
    expect(mocks.updateUser).toHaveBeenCalledWith({
      where: { id: "user-1", active: true },
      data: { password: "bcrypt-hash" },
    });
    expect(mocks.revokeSessions).toHaveBeenCalledWith({
      where: { userId: "user-1", revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
    expect(mocks.updateResetTokens).toHaveBeenLastCalledWith({
      where: { userId: "user-1", id: { not: "reset-1" }, usedAt: null },
      data: { usedAt: expect.any(Date) },
    });
    expect(mocks.transaction).toHaveBeenCalledOnce();
  });

  it("does not update or unlock sessions if the account is deactivated during the reset transaction", async () => {
    mocks.updateUser.mockResolvedValue({ count: 0 });

    await expect(
      PasswordRecoveryService.resetPassword(resetToken, "new-password-123")
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "PASSWORD_RESET_TOKEN_INVALID",
    });

    expect(mocks.revokeSessions).not.toHaveBeenCalled();
  });

  it("rejects a token that another request consumed before the transaction", async () => {
    mocks.updateResetTokens.mockResolvedValue({ count: 0 });

    await expect(
      PasswordRecoveryService.resetPassword(resetToken, "new-password-123")
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "PASSWORD_RESET_TOKEN_INVALID",
    });

    expect(mocks.updateUser).not.toHaveBeenCalled();
    expect(mocks.revokeSessions).not.toHaveBeenCalled();
  });
});
