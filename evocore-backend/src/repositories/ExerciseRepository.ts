import { prisma } from "../lib/prisma";

export class ExerciseRepository {

  async create(data: {
    workoutId: string;
    exerciseName: string;
    sets: number;
    repetitions: number;
    restSeconds: number;
    exerciseOrder: number;
  }) {
    return prisma.exercise.create({
      data
    });
  }

  async findByWorkout(workoutId: string) {
    return prisma.exercise.findMany({
      where: {
        workoutId
      }
    });
  }

  async findById(id: string) {
    return prisma.exercise.findUnique({
      where: {
        id
      }
    });
  }

  async update(id: string, data: any) {
    return prisma.exercise.update({
      where: {
        id
      },
      data
    });
  }

  async delete(id: string) {
    return prisma.exercise.delete({
      where: {
        id
      }
    });
  }
}