import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

interface CreateInstructorRequestData {
  name: string;
  email: string;
  specialty: string;
}

export async function createInstructorRegistrationRequest(
  data: CreateInstructorRequestData
) {
  const email = data.email.trim().toLowerCase();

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