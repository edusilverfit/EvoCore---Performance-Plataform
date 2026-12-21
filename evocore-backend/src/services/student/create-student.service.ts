import bcrypt from "bcrypt";

import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";
import { generateStudentQrCode } from "../access/generate-student-qr.service";

interface CreateStudentDTO {
  name: string;
  email: string;
  password: string;
  phone?: string;
  birthDate?: string;
  address?: string;
}

export async function createStudentService(
  data: CreateStudentDTO,
  actorId: string | null,
  gymId: string | null = null
) {
  const normalizedEmail = data.email.trim().toLowerCase();

  const existingUser = await prisma.user.findUnique({
    where: {
      email: normalizedEmail,
    },
  });

  if (existingUser) {
    throw new AppError(
      "E-mail já cadastrado.",
      409,
      "EMAIL_ALREADY_EXISTS"
    );
  }

  const hashedPassword = await bcrypt.hash(data.password, 10);
  const { tokenHash, qrCode } = await generateStudentQrCode();

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: data.name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: "STUDENT",
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        gymId,
        phone: data.phone,
        birthDate: data.birthDate
          ? new Date(data.birthDate)
          : undefined,
        address: data.address,
        qrCodeTokenHash: tokenHash,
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
      },
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: "STUDENT_CREATED",
        entityType: "STUDENT",
        entityId: student.id,
        metadata: {
          fields: Object.keys(data).filter(
            (field) => field !== "password"
          ),
          source: actorId ? "ADMIN" : "SELF_REGISTRATION",
        },
      },
    });

    return {
      user,
      student,
      qrCode,
    };
  });
}
