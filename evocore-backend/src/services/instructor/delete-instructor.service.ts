import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

export async function deleteInstructorService(id: string, gymId: string | null = null) {
  const instructor = await prisma.instructor.findFirst({
    where: { id, gymId },
    select: { id: true, userId: true },
  });
  if (!instructor) throw new AppError("Professor não encontrado.", 404);
  const updated = await prisma.user.updateMany({
    where: { id: instructor.userId },
    data: { active: false },
  });
  if (updated.count !== 1) throw new AppError("Professor não encontrado.", 404);
  return prisma.user.findUnique({ where: { id: instructor.userId } });
}