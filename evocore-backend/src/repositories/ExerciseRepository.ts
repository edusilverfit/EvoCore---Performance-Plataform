import { prisma } from "../lib/prisma";
import type { ExerciseInput } from "../services/ExerciseService";

type ExerciseCreateData = Omit<ExerciseInput, "workoutId"> & { workoutId: string };

export class ExerciseRepository {
  async create(data: ExerciseCreateData) {
    return prisma.exercise.create({ data });
  }

  async findByWorkout(workoutId: string) {
    return prisma.exercise.findMany({
      where: { workoutId },
      orderBy: { exerciseOrder: "asc" },
      include: {
        libraryItem: {
          select: { id: true, name: true, muscleGroup: true },
        },
      },
    });
  }

  async findById(id: string) {
    return prisma.exercise.findUnique({ where: { id } });
  }

  async update(id: string, data: Partial<Omit<ExerciseInput, "workoutId">>) {
    return prisma.exercise.update({
      where: { id },
      data,
    });
  }

  async delete(id: string) {
    return prisma.exercise.delete({ where: { id } });
  }
}
