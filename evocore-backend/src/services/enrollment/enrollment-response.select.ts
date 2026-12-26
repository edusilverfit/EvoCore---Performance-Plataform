import { Prisma } from "@prisma/client";

export const enrollmentStudentResponseSelect = {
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
      createdAt: true,
      updatedAt: true,
    },
  },
} satisfies Prisma.StudentSelect;
