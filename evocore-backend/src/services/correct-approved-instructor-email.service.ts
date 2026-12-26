import { createHash, randomBytes } from "crypto";

import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

interface CorrectInstructorEmailDTO {
  requestId: string;
  newEmail: string;
  reviewedById: string;
  gymId: string;
}

export async function correctApprovedInstructorEmail(
  data: CorrectInstructorEmailDTO
) {
  const newEmail = data.newEmail.trim().toLowerCase();

  const request = await prisma.instructorRegistrationRequest.findFirst({ where: { id: data.requestId, gymId: data.gymId } });

  if (!request || request.status !== "APPROVED") {
    throw new AppError(
      "Solicitação aprovada não encontrada.",
      404,
      "APPROVED_REQUEST_NOT_FOUND"
    );
  }

  const user = await prisma.user.findUnique({
    where: {
      email: request.email,
    },
  });

  if (!user || user.role !== "INSTRUCTOR") {
    throw new AppError(
      "Conta de professor não encontrada.",
      404,
      "INSTRUCTOR_NOT_FOUND"
    );
  }

  const instructor = await prisma.instructor.findUnique({ where: { userId: user.id }, select: { gymId: true } });
  if (!instructor || instructor.gymId !== data.gymId) throw new AppError("Professor não pertence a esta academia.", 404, "INSTRUCTOR_NOT_FOUND");

  if (user.email === newEmail) {
    throw new AppError(
      "O novo e-mail é igual ao atual.",
      400,
      "EMAIL_UNCHANGED"
    );
  }

  const existingUser = await prisma.user.findUnique({
    where: {
      email: newEmail,
    },
  });

  if (existingUser) {
    throw new AppError(
      "Este e-mail já pertence a outra conta.",
      409,
      "EMAIL_ALREADY_EXISTS"
    );
  }

  const invitationToken = randomBytes(32).toString("hex");

  const tokenHash = createHash("sha256")
    .update(invitationToken)
    .digest("hex");

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: {
        id: user.id,
      },
      data: {
        email: newEmail,
      },
    });

    const updatedRequest = await tx.instructorRegistrationRequest.updateMany({
      where: { id: request.id, gymId: data.gymId, status: "APPROVED" },
      data: {
        email: newEmail,
      },
    });
    if (updatedRequest.count !== 1) {
      throw new AppError("Solicitação aprovada não encontrada.", 404, "APPROVED_REQUEST_NOT_FOUND");
    }

    await tx.instructorRegistrationRequest.updateMany({
      where: {
        gymId: data.gymId,
        email: newEmail,
        status: "PENDING",
      },
      data: {
        status: "REJECTED",
        reviewedAt: new Date(),
        reviewedById: data.reviewedById,
      },
    });

    await tx.instructorInvitation.upsert({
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
  });

  return {
    email: newEmail,
    name: user.name,
    invitationToken,
    expiresAt,
  };
}