import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn(),
}));

vi.mock("../services/EmailService", () => ({
  EmailService: { send: mocks.sendEmail },
}));

import { prisma } from "../lib/prisma";
import { PasswordService } from "../services/PasswordService";
import { PasswordRecoveryService } from "../services/PasswordRecoveryService";

const initialPassword = "initial-password-123";
const replacementPassword = "replacement-password-456";

let userId = "";
let email = "";

describe("PostgreSQL integration: password recovery", () => {
  beforeAll(async () => {
    vi.stubEnv("PASSWORD_RESET_URL", "https://app.example.test/reset-password");
    vi.stubEnv("NODE_ENV", "test");

    email = `password-recovery-${randomUUID()}@integration.evocore.test`;
    const user = await prisma.user.create({
      data: {
        name: "Password Recovery Integration",
        email,
        password: await PasswordService.hash(initialPassword),
        role: "STUDENT",
        active: true,
      },
      select: { id: true },
    });
    userId = user.id;

    await prisma.userSession.create({
      data: {
        id: randomUUID(),
        userId,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
  }, 30_000);

  afterAll(async () => {
    try {
      if (userId) {
        await prisma.passwordResetToken.deleteMany({ where: { userId } });
        await prisma.userSession.deleteMany({ where: { userId } });
        await prisma.user.deleteMany({ where: { id: userId } });
      }
    } finally {
      vi.unstubAllEnvs();
      await prisma.$disconnect();
    }
  }, 30_000);

  it("persists only the token hash, consumes it once, and revokes all existing sessions", async () => {
    mocks.sendEmail.mockReset();
    mocks.sendEmail.mockResolvedValue({ id: "mock-email" });

    await PasswordRecoveryService.requestPasswordReset(email);

    expect(mocks.sendEmail).toHaveBeenCalledOnce();
    const emailPayload = mocks.sendEmail.mock.calls[0][0];
    const resetUrl = new URL(emailPayload.text.match(/https:\/\/[^\s]+/)[0]);
    const token = resetUrl.searchParams.get("token");
    expect(token).toMatch(/^[a-f0-9]{64}$/);

    const tokenHash = createHash("sha256").update(token!).digest("hex");
    expect(tokenHash).not.toBe(token);

    const storedToken = await prisma.passwordResetToken.findUniqueOrThrow({
      where: { tokenHash },
    });
    expect(storedToken.userId).toBe(userId);
    expect(storedToken.usedAt).toBeNull();
    expect(storedToken.expiresAt.getTime()).toBeGreaterThan(Date.now());

    await PasswordRecoveryService.resetPassword(token!, replacementPassword);

    const updatedUser = await prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { password: true },
    });
    expect(await PasswordService.compare(replacementPassword, updatedUser.password)).toBe(true);
    expect(await PasswordService.compare(initialPassword, updatedUser.password)).toBe(false);

    const consumedToken = await prisma.passwordResetToken.findUniqueOrThrow({
      where: { tokenHash },
    });
    expect(consumedToken.usedAt).toBeInstanceOf(Date);

    const sessions = await prisma.userSession.findMany({
      where: { userId },
    });
    expect(sessions.length).toBeGreaterThan(0);
    expect(sessions.every((session) => session.revokedAt instanceof Date)).toBe(true);

    await expect(
      PasswordRecoveryService.resetPassword(token!, "another-password-789")
    ).rejects.toMatchObject({
      statusCode: 400,
      code: "PASSWORD_RESET_TOKEN_INVALID",
    });
  });

  it("invalidates earlier reset links when a newer request is issued", async () => {
    mocks.sendEmail.mockReset();
    mocks.sendEmail.mockResolvedValue({ id: "mock-email" });

    await PasswordRecoveryService.requestPasswordReset(email);
    await PasswordRecoveryService.requestPasswordReset(email);

    expect(mocks.sendEmail).toHaveBeenCalledTimes(2);
    const firstUrl = new URL(mocks.sendEmail.mock.calls[0][0].text.match(/https:\/\/[^\s]+/)[0]);
    const secondUrl = new URL(mocks.sendEmail.mock.calls[1][0].text.match(/https:\/\/[^\s]+/)[0]);
    const firstToken = firstUrl.searchParams.get("token")!;
    const secondToken = secondUrl.searchParams.get("token")!;
    const firstHash = createHash("sha256").update(firstToken).digest("hex");
    const secondHash = createHash("sha256").update(secondToken).digest("hex");

    const firstRecord = await prisma.passwordResetToken.findUniqueOrThrow({
      where: { tokenHash: firstHash },
    });
    const secondRecord = await prisma.passwordResetToken.findUniqueOrThrow({
      where: { tokenHash: secondHash },
    });

    expect(firstRecord.usedAt).toBeInstanceOf(Date);
    expect(secondRecord.usedAt).toBeNull();
  });
});
