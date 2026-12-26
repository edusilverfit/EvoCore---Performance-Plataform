import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

interface UpdateStudentDTO {
  id: string;
  actorId: string;
  gymId?: string | null;
  phone?: string;
  address?: string;
  active?: boolean;
}

export async function updateStudentService(
  data: UpdateStudentDTO
) {
  return prisma.$transaction(async (tx) => {
    const student = await tx.student.findUnique({
      where: {
        id: data.id,
        gymId: data.gymId ?? null,
      },
    });

    if (!student) {
      throw new AppError("Aluno não encontrado.", 404, "STUDENT_NOT_FOUND");
    }

    await tx.student.update({
      where: {
        id: data.id,
        gymId: data.gymId ?? null,
      },
      data: {
        phone: data.phone,
        address: data.address,
        active: data.active,
      },
    });

    if (data.active !== undefined) {
      await tx.user.update({
        where: {
          id: student.userId,
        },
        data: {
          active: data.active,
        },
      });
    }

    const updatedStudent = await tx.student.findUniqueOrThrow({
      where: {
        id: data.id,
        gymId: data.gymId ?? null,
      },
      select: {
        id: true,
        userId: true,
        phone: true,
        birthDate: true,
        address: true,
        active: true,
        createdAt: true,
        updatedAt: true,
        gymId: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            active: true,
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: data.actorId,
        action: "STUDENT_UPDATED",
        entityType: "STUDENT",
        entityId: data.id,
        metadata: {
          changedFields: Object.keys(data).filter(
            (field) => field !== "id" && field !== "actorId"
          ),
        },
      },
    });

    return updatedStudent;
  });
}