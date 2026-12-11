import { prisma } from "../lib/prisma";


export async function listInstructorRegistrationRequests() {
  return prisma.instructorRegistrationRequest.findMany({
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