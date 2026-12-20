import { prisma } from "../../lib/prisma";
import { instructorStudentScope } from "../../authorization/resource-access";

export async function listInstructorStudentsService(instructorUserId: string, gymId: string | null = null) {
  return prisma.student.findMany({
    where: {
      gymId,
      active: true,
      user: { is: { active: true } },
      ...instructorStudentScope(instructorUserId, gymId),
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
