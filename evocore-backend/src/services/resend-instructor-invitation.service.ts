import { createHash, randomBytes } from "crypto";

import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

interface ResendInstructorInvitationDTO {
  requestId: string;
  gymId: string;
}

export async function resendInstructorInvitation(
  data: ResendInstructorInvitationDTO
) {
  const request = await prisma.instructorRegistrationRequest.findFirst({
    where: { id: data.requestId, gymId: data.gymId },
  });

  if (!request || request.status !== "APPROVED") {
    throw new AppError(
      "Solicitação aprovada não encontrada.",
      404,
      "APPROVED_REQUEST_NOT_FOUND"
    );
  }

  const email = request.email.trim().toLowerCase();

  const user = await prisma.user.findUnique({
    where: {
      email,
    },
  });

  if (!user || user.role !== "INSTRUCTOR") {
    throw new AppError(
      "Conta de professor não encontrada.",
      404,
      "INSTRUCTOR_NOT_FOUND"
    );
  }

  const instructor = await prisma.instructor.findUnique({
    where: { userId: user.id },
    select: { gymId: true },
  });

  if (!instructor || instructor.gymId !== data.gymId) {
    throw new AppError("Professor não pertence a esta academia.", 404, "INSTRUCTOR_NOT_FOUND");
  }

  if (user.active) {
    throw new AppError(
      "Esta conta já foi ativada.",
      409,
      "ACCOUNT_ALREADY_ACTIVE"
    );
  }

  const invitationToken = randomBytes(32).toString("hex");

  const tokenHash = createHash("sha256")
    .update(invitationToken)
    .digest("hex");

  const expiresAt = new Date(
    Date.now() + 24 * 60 * 60 * 1000
  );

  await prisma.instructorInvitation.upsert({
    where: {
      userId: user.id,
    },
    create: {
      userId: user.id,
      tokenHash,
      expiresAt,
    },
    update: {
      tokenHash,
      expiresAt,
      usedAt: null,
    },
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
    },
    invitationToken,
    expiresAt,
  };
}