import bcrypt from "bcrypt";

import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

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
  actorId: string
) {
  const existingUser = await prisma.user.findUnique({
    where: {
      email: data.email.toLowerCase()
    }
  });

  if (existingUser) {
    throw new AppError("E-mail já cadastrado.", 409, "EMAIL_ALREADY_EXISTS");
  }

  const hashedPassword = await bcrypt.hash(
    data.password,
    10
  );

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        password: hashedPassword,
        role: "STUDENT"
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true
      }
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        phone: data.phone,
        birthDate: data.birthDate
          ? new Date(data.birthDate)
          : undefined,
        address: data.address
      }
    });

    await tx.auditLog.create({
      data: {
        actorId,
        action: "STUDENT_CREATED",
        entityType: "STUDENT",
        entityId: student.id,
        metadata: {
          fields: Object.keys(data).filter((field) => field !== "password"),
        },
      },
    });

    return {
      user,
      student
    };
  });
}