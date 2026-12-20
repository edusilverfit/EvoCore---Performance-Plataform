import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface UpdateInstructorDTO { id: string; specialty?: string }

export async function updateInstructorService(data: UpdateInstructorDTO, gymId: string | null = null) {
  const instructor = await prisma.instructor.findFirst({ where: { id: data.id, gymId }, select: { id: true } });
  if (!instructor) throw new AppError("Professor não encontrado.", 404);
  const result = await prisma.instructor.updateMany({
    where: { id: data.id, gymId },
    data: { specialty: data.specialty },
  });
  if (result.count !== 1) throw new AppError("Professor não encontrado.", 404);
  return prisma.instructor.findFirst({
    where: { id: data.id, gymId },
    include: { user: { select: { id: true, name: true, email: true, role: true, active: true, createdAt: true } } },
  });
}