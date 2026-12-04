import { prisma } from "../lib/prisma";
import { ExerciseRepository } from "../repositories/ExerciseRepository";

export class ExerciseService {

  private repository =
    new ExerciseRepository();

  async create(data: {
    workoutId: string;
    exerciseName: string;
    sets: number;
    repetitions: number;
    restSeconds: number;
    exerciseOrder: number;
  }) {

    const workout =
      await prisma.workout.findUnique({
        where: {
          id: data.workoutId
        }
      });

    if (!workout) {
      throw new Error(
        "Treino não encontrado"
      );
    }

    return this.repository.create(data);
  }

  async findByWorkout(workoutId: string) {
    return this.repository.findByWorkout(
      workoutId
    );
  }

  async findById(id: string) {
    return this.repository.findById(id);
  }

  async update(
    id: string,
    data: any
  ) {
    return this.repository.update(
      id,
      data
    );
  }

  async delete(id: string) {
    return this.repository.delete(id);
  }
}