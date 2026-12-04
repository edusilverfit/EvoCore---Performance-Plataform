import { prisma } from "../../lib/prisma";

export async function listInstructorStudentsService() {
  return prisma.student.findMany({
    where: {
      active: true,
    },
    select: {
      id: true,
      active: true,
      user: {
        select: {
          name: true,
        },
      },
    },
    orderBy: {
      user: {
        name: "asc",
      },
    },
  });
}
