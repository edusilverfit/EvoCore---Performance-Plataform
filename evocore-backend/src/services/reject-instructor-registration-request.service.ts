import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

interface RejectInstructorRequestDTO {
  requestId: string;
  reviewedById: string;
  gymId: string;
}

export async function rejectInstructorRegistrationRequest(
  data: RejectInstructorRequestDTO
) {
  const request = await prisma.instructorRegistrationRequest.findFirst({
    where: { id: data.requestId, gymId: data.gymId },
    select: { id: true, status: true },
  });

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

  const result = await prisma.instructorRegistrationRequest.updateMany({
    where: {
      id: data.requestId,
      gymId: data.gymId,
      status: "PENDING",
    },
    data: {
      status: "REJECTED",
      reviewedAt: new Date(),
      reviewedById: data.reviewedById,
    },
  });

  if (result.count !== 1) {
    throw new AppError(
      "Esta solicitação já foi analisada.",
      409,
      "REQUEST_ALREADY_REVIEWED"
    );
  }

  return prisma.instructorRegistrationRequest.findFirst({
    where: { id: data.requestId, gymId: data.gymId },
    select: {
      id: true,
      name: true,
      email: true,
      specialty: true,
      status: true,
      reviewedAt: true,
    },
  });
}