import bcrypt from "bcrypt";

import { prisma } from "../../lib/prisma";

import { AppError } from "../../errors/AppError";

interface CreateInstructorDTO {
  name: string;
  email: string;
  password: string;
  specialty: string;
}

export async function createInstructorService(
  data: CreateInstructorDTO
) {
  const existingUser =
    await prisma.user.findUnique({
      where: {
        email: data.email.toLowerCase(),
      },
    });

  if (existingUser) {
    throw new AppError(
      "E-mail já cadastrado.",
      409
    );
  }

  const passwordHash =
    await bcrypt.hash(data.password, 10);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        password: passwordHash,
        role: "INSTRUCTOR",
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
      },
    });

    const instructor =
      await tx.instructor.create({
        data: {
          userId: user.id,
          specialty: data.specialty,
        },
      });

    return {
      user,
      instructor,
    };
  });
}