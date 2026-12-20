import { prisma } from "../lib/prisma";
import type { ExerciseInput } from "../services/ExerciseService";

type ExerciseCreateData = Omit<ExerciseInput, "workoutId"> & { workoutId: string };

function tenantWorkoutScope(gymId: string | null) {
  return {
    student: { is: { gymId } },
    instructor: { is: { gymId } },
  };
}

export class ExerciseRepository {
  async create(data: ExerciseCreateData) {
    return prisma.exercise.create({ data });
  }

  async findByWorkout(workoutId: string, gymId: string | null = null) {
    return prisma.exercise.findMany({
      where: { workoutId, workout: { is: tenantWorkoutScope(gymId) } },
      orderBy: { exerciseOrder: "asc" },
      include: {
        libraryItem: {
          select: { id: true, name: true, muscleGroup: true },
        },
      },
    });
  }

  async findById(id: string, gymId: string | null = null) {
    return prisma.exercise.findFirst({
      where: { id, workout: { is: tenantWorkoutScope(gymId) } },
    });
  }

  async update(id: string, data: Partial<Omit<ExerciseInput, "workoutId">>, gymId: string | null = null) {
    const updated = await prisma.exercise.updateMany({
      where: { id, workout: { is: tenantWorkoutScope(gymId) } },
      data,
    });
    if (updated.count !== 1) return null;
    return this.findById(id, gymId);
  }

  async delete(id: string, gymId: string | null = null) {
    const exercise = await this.findById(id, gymId);
    if (!exercise) return null;
    const deleted = await prisma.exercise.deleteMany({
      where: { id, workout: { is: tenantWorkoutScope(gymId) } },
    });
    return deleted.count === 1 ? exercise : null;
  }
}
