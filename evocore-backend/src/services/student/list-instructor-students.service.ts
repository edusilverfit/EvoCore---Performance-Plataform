import { prisma } from "../../lib/prisma";
import { instructorStudentScope } from "../../authorization/resource-access";

export async function listInstructorStudentsService(instructorUserId: string) {
  return prisma.student.findMany({
    where: {
      active: true,
      user: { is: { active: true } },
      ...instructorStudentScope(instructorUserId),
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
