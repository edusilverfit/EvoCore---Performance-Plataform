import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { generateStudentQrCode } from "../access/generate-student-qr.service";

interface RegenerateStudentQrDTO {
  studentId: string;
  actorId: string;
  gymId?: string | null;
}

export async function regenerateStudentQrService({
  studentId,
  actorId,
  gymId,
}: RegenerateStudentQrDTO) {
  const student = await prisma.student.findUnique({
    where: {
      id: studentId,
      gymId: gymId ?? null,
    },
    include: {
      user: {
        select: {
          name: true,
          email: true,
        },
      },
    },
  });

  if (!student) {
    throw new AppError("Aluno não encontrado.", 404);
  }

  const { tokenHash, qrCode } = await generateStudentQrCode();

  await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: {
        id: studentId,
        gymId: gymId ?? null,
      },
      data: {
        qrCodeTokenHash: tokenHash,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: "STUDENT_QR_CODE_REGENERATED",
        entityType: "STUDENT",
        entityId: studentId,
        metadata: {
          studentName: student.user.name,
        },
      },
    });
  });

  return {
    student: {
      id: student.id,
      name: student.user.name,
      email: student.user.email,
    },
    qrCode,
  };
}