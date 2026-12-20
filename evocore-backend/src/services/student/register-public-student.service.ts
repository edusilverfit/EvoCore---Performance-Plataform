import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { createStudentService } from "./create-student.service";

type PublicStudentInput = {
  name: string;
  email: string;
  password: string;
  gymSlug: string;
};

export async function registerPublicStudentService(input: PublicStudentInput) {
  const slug = input.gymSlug.trim().toLowerCase();
  const gym = await prisma.gym.findUnique({
    where: { slug },
    select: { id: true },
  });

  if (!gym) {
    throw new AppError("Academia não encontrada. Verifique o link de cadastro.", 404, "GYM_NOT_FOUND");
  }

  const { gymSlug: _gymSlug, ...studentData } = input;
  return createStudentService(studentData, null, gym.id);
}
