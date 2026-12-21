import { prisma } from "../../lib/prisma";
import { enrollmentStudentResponseSelect } from "./enrollment-response.select";

export async function listEnrollmentsService(gymId: string | null) {
  return prisma.enrollment.findMany({
    where: { gymId },
    include: {
      student: {
        select: enrollmentStudentResponseSelect,
      },
      plan: true,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
}
