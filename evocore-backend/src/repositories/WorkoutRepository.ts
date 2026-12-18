import { prisma } from "../lib/prisma";
import type { Prisma } from "@prisma/client";

export class WorkoutRepository {
  async create(data: Prisma.WorkoutUncheckedCreateInput, transaction?: Prisma.TransactionClient) {
    const client = transaction ?? prisma;
    return client.workout.create({ data });
  }

  async findAll(instructorUserId?: string) {
    return prisma.workout.findMany({
      where: instructorUserId
        ? { instructor: { is: { userId: instructorUserId } } }
        : undefined,
      include: {
        student: {
          select: {
            id: true,
            active: true,
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        instructor: {
          select: {
            id: true,
            specialty: true,
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
        exercises: { orderBy: { exerciseOrder: "asc" } },
      },
      orderBy: { createdAt: "desc" },
    });
  }

  async findById(id: string) {
    return prisma.workout.findUnique({
      where: { id },
      include: {
        exercises: { orderBy: { exerciseOrder: "asc" } },
      },
    });
  }

  async delete(id: string) {
    return prisma.workout.delete({ where: { id } });
  }
}
