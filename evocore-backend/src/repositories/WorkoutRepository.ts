import { prisma } from "../lib/prisma";
import type { Prisma } from "@prisma/client";

export class WorkoutRepository {
  async create(data: Prisma.WorkoutUncheckedCreateInput, transaction?: Prisma.TransactionClient) {
    const client = transaction ?? prisma;
    return client.workout.create({ data });
  }

  async findAll(instructorUserId?: string, gymId: string | null = null) {
    return prisma.workout.findMany({
      where: {
        student: { is: { gymId } },
        instructor: { is: { ...(instructorUserId ? { userId: instructorUserId } : {}), gymId } },
      },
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

  async findById(id: string, gymId: string | null = null) {
    return prisma.workout.findFirst({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
      include: {
        exercises: { orderBy: { exerciseOrder: "asc" } },
      },
    });
  }

  async delete(id: string, gymId: string | null = null) {
    const workout = await prisma.workout.findFirst({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
    });
    if (!workout) return null;
    await prisma.workout.deleteMany({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
    });
    return workout;
  }
}
