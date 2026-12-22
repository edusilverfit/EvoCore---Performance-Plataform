import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";


export async function listInstructorRegistrationRequests(gymId: string | null | undefined) {
  if (!gymId) throw new AppError("Academia não selecionada.", 409, "GYM_CONTEXT_REQUIRED");
  return prisma.instructorRegistrationRequest.findMany({
    where: { gymId },
    orderBy: {
      createdAt: "desc",
    },
    select: {
      id: true,
      name: true,
      email: true,
      specialty: true,
      status: true,
      createdAt: true,
      reviewedAt: true,
      reviewedBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });
}