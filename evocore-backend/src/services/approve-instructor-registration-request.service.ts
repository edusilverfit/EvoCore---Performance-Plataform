import { createHash, randomBytes } from "crypto";

import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

interface ApproveInstructorRequestDTO {
  requestId: string;
  reviewedById: string;
  gymId: string;
}

export async function approveInstructorRegistrationRequest(
  data: ApproveInstructorRequestDTO
) {
  const request = await prisma.instructorRegistrationRequest.findFirst({ where: { id: data.requestId, gymId: data.gymId } });

  if (!request) {
    throw new AppError(
      "Solicitação não encontrada.",
      404,
      "REQUEST_NOT_FOUND"
    );
  }

  if (request.status !== "PENDING") {
    throw new AppError(
      "Esta solicitação já foi analisada.",
      409,
      "REQUEST_ALREADY_REVIEWED"
    );
  }

  const email = request.email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw new AppError(
      "Este e-mail já possui uma conta no EvoCore.",
      409,
      "EMAIL_ALREADY_EXISTS"
    );
  }

  const token = randomBytes(32).toString("hex");

  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: request.name,
        email,
        password: "",
        role: "INSTRUCTOR",
        active: false,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
      },
    });

    const instructor = await tx.instructor.create({
      data: {
        userId: user.id,
        specialty: request.specialty,
        gymId: data.gymId,
      },
    });

    await tx.instructorInvitation.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const reviewed = await tx.instructorRegistrationRequest.updateMany({
      where: { id: request.id, gymId: data.gymId, status: "PENDING" },
      data: {
        status: "APPROVED",
        reviewedAt: new Date(),
        reviewedById: data.reviewedById,
      },
    });
    if (reviewed.count !== 1) {
      throw new AppError("Esta solicitação já foi analisada.", 409, "REQUEST_ALREADY_REVIEWED");
    }

    return {
      user,
      instructor,
      invitationToken: token,
      expiresAt,
    };
  });
}