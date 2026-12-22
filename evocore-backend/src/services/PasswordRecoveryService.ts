import { createHash, randomBytes } from "node:crypto";

import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { EmailService } from "./EmailService";
import { PasswordService } from "./PasswordService";

const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function buildResetUrl(token: string) {
  const configuredUrl = process.env.PASSWORD_RESET_URL;
  if (!configuredUrl) {
    throw new Error("PASSWORD_RESET_URL is not configured.");
  }

  const url = new URL(configuredUrl);
  if (
    !["https:", "http:"].includes(url.protocol) ||
    (process.env.NODE_ENV === "production" && url.protocol !== "https:")
  ) {
    throw new Error("PASSWORD_RESET_URL must use HTTPS in production.");
  }

  url.searchParams.set("token", token);
  return url.toString();
}

export class PasswordRecoveryService {
  static async requestPasswordReset(email: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, active: true },
    });

    // Do not disclose whether the address belongs to an account.
    if (!user || !user.active) return;

    const token = randomBytes(32).toString("hex");
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    const resetToken = await prisma.$transaction(async (tx) => {
      await tx.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      });

      return tx.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt,
        },
        select: { id: true },
      });
    });

    try {
      const resetUrl = buildResetUrl(token);
      const htmlResetUrl = resetUrl
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
      await EmailService.send({
        to: user.email,
        subject: "Redefinição de senha do EvoCore",
        text:
          `Recebemos uma solicitação para redefinir a senha da sua conta EvoCore. ` +
          `Acesse o link a seguir em até 30 minutos: ${resetUrl}\n\n` +
          "Se você não solicitou esta alteração, ignore este e-mail.",
        html:
          "<p>Recebemos uma solicitação para redefinir a senha da sua conta EvoCore.</p>" +
          `<p><a href="${htmlResetUrl}">Criar uma nova senha</a></p>` +
          "<p>Este link expira em 30 minutos e pode ser usado uma única vez.</p>" +
          "<p>Se você não solicitou esta alteração, ignore este e-mail.</p>",
      });
    } catch {
      // A failed delivery must not leave a usable reset token behind.
      await prisma.passwordResetToken.updateMany({
        where: { id: resetToken.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      console.error("[PASSWORD_RESET_EMAIL_FAILED]");
    }
  }

  static async resetPassword(token: string, newPassword: string) {
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      throw new AppError(
        "O link de redefinição é inválido ou expirou.",
        400,
        "PASSWORD_RESET_TOKEN_INVALID"
      );
    }
    if (newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
      throw new AppError(
        "A senha deve conter pelo menos 8 caracteres e no máximo 72 bytes.",
        400,
        "INVALID_PASSWORD"
      );
    }

    const tokenHash = hashToken(token);
    const now = new Date();
    const resetRecord = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        usedAt: true,
        user: { select: { active: true } },
      },
    });

    if (
      !resetRecord ||
      resetRecord.usedAt ||
      resetRecord.expiresAt <= now ||
      !resetRecord.user.active
    ) {
      throw new AppError(
        "O link de redefinição é inválido ou expirou.",
        400,
        "PASSWORD_RESET_TOKEN_INVALID"
      );
    }

    const passwordHash = await PasswordService.hash(newPassword);

    await prisma.$transaction(async (tx) => {
      const consumed = await tx.passwordResetToken.updateMany({
        where: {
          id: resetRecord.id,
          tokenHash,
          userId: resetRecord.userId,
          usedAt: null,
          expiresAt: { gt: now },
        },
        data: { usedAt: now },
      });

      if (consumed.count !== 1) {
        throw new AppError(
          "O link de redefinição é inválido ou expirou.",
          400,
          "PASSWORD_RESET_TOKEN_INVALID"
        );
      }

      const updatedUser = await tx.user.updateMany({
        where: { id: resetRecord.userId, active: true },
        data: { password: passwordHash },
      });

      if (updatedUser.count !== 1) {
        throw new AppError(
          "O link de redefinição é inválido ou expirou.",
          400,
          "PASSWORD_RESET_TOKEN_INVALID"
        );
      }

      await tx.userSession.updateMany({
        where: { userId: resetRecord.userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.passwordResetToken.updateMany({
        where: {
          userId: resetRecord.userId,
          id: { not: resetRecord.id },
          usedAt: null,
        },
        data: { usedAt: now },
      });
    });
  }
}
