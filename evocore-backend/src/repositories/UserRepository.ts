import { prisma } from "../lib/prisma";
import { Prisma } from "@prisma/client";

export class UserRepository {

  async findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email }
    });
  }

  async create(data: Prisma.UserCreateInput, gymId: string) {
    return prisma.$transaction((tx) =>
      tx.user.create({
        data: {
          ...data,
          ...(data.role === "ADMIN" ? { gyms: { connect: { id: gymId } } } : {}),
          ...(data.role === "INSTRUCTOR" ? { instructor: { create: { gymId } } } : {}),
        },
      })
    );
  }
}
