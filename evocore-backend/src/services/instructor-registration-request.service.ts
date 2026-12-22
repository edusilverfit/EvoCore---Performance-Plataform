import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

interface CreateInstructorRequestData {
  name: string;
  email: string;
  specialty: string;
  gymSlug: string;
}

export async function createInstructorRegistrationRequest(
  data: CreateInstructorRequestData
) {
  const email = data.email.trim().toLowerCase();
  const gym = await prisma.gym.findUnique({
    where: { slug: data.gymSlug.trim().toLowerCase() },
    select: { id: true },
  });

  if (!gym) {
    throw new AppError("Academia não encontrada.", 404, "GYM_NOT_FOUND");
  }

  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw new AppError(
      "Este e-mail já possui uma conta no EvoCore.",
      409,
      "EMAIL_ALREADY_EXISTS"
    );
  }

  const existingRequest =
    await prisma.instructorRegistrationRequest.findFirst({
      where: {
        email,
        gymId: gym.id,
        status: "PENDING",
      },
    });

  if (existingRequest) {
    throw new AppError(
      "Já existe uma solicitação pendente para este e-mail.",
      409,
      "REQUEST_ALREADY_EXISTS"
    );
  }

  return prisma.instructorRegistrationRequest.create({
    data: {
      name: data.name.trim(),
      email,
      specialty: data.specialty.trim(),
      gymId: gym.id,
    },
    select: {
      id: true,
      name: true,
      email: true,
      specialty: true,
      status: true,
      createdAt: true,
    },
  });
}