import { createHash } from "crypto";

import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { PasswordService } from "./PasswordService";

interface AcceptInstructorInvitationDTO {
  token: string;
  password: string;
}

export async function acceptInstructorInvitation(
  data: AcceptInstructorInvitationDTO
) {
  const tokenHash = createHash("sha256")
    .update(data.token)
    .digest("hex");

  const now = new Date();

  const invitation = await prisma.instructorInvitation.findFirst({
    where: {
      tokenHash,
      usedAt: null,
      expiresAt: {
        gt: now,
      },
    },
    include: {
      user: true,
    },
  });

  if (!invitation) {
    throw new AppError(
      "Convite inválido, expirado ou já utilizado.",
      400,
      "INVALID_OR_EXPIRED_INVITATION"
    );
  }

  if (invitation.user.active) {
    throw new AppError(
      "Esta conta já foi ativada.",
      409,
      "ACCOUNT_ALREADY_ACTIVE"
    );
  }

  const hashedPassword = await PasswordService.hash(data.password);

  return prisma.$transaction(async (tx) => {
    const updatedInvitation = await tx.instructorInvitation.updateMany({
      where: {
        id: invitation.id,
        usedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      data: {
        usedAt: new Date(),
      },
    });

    if (updatedInvitation.count !== 1) {
      throw new AppError(
        "Convite inválido, expirado ou já utilizado.",
        400,
        "INVALID_OR_EXPIRED_INVITATION"
      );
    }

    const user = await tx.user.update({
      where: {
        id: invitation.userId,
      },
      data: {
        password: hashedPassword,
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

    return user;
  });
}