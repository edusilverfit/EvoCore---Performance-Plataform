import { prisma } from "../lib/prisma";
import { WorkoutRepository } from "../repositories/WorkoutRepository";

export class WorkoutService {

  private repository =
    new WorkoutRepository();

  async create(data: {
    studentId: string;
    instructorId: string;
    name: string;
    notes?: string;
  }, actorId: string) {

    if (!data.name?.trim()) {
      throw new Error("Nome do treino é obrigatório");
    }

    if (!data.studentId) {
      throw new Error("Aluno obrigatório");
    }

    if (!data.instructorId) {
      throw new Error("Instrutor obrigatório");
    }

    const student =
      await prisma.student.findUnique({
        where: {
          id: data.studentId
        }
      });

    if (!student) {
      throw new Error(
        "Aluno não encontrado"
      );
    }

    const instructor =
      await prisma.instructor.findUnique({
        where: {
          id: data.instructorId
        }
      });

    if (!instructor) {
      throw new Error(
        "Instrutor não encontrado"
      );
    }

    return prisma.$transaction(async (tx) => {
      const workout = await this.repository.create(data, tx);

      await tx.auditLog.create({
        data: {
          actorId,
          action: "WORKOUT_CREATED",
          entityType: "WORKOUT",
          entityId: workout.id,
          metadata: {
            studentId: data.studentId,
            instructorId: data.instructorId,
          },
        },
      });

      return workout;
    });
  }

  async findAll() {
    return this.repository.findAll();
  }

  async findById(id: string) {
    return this.repository.findById(id);
  }

  async delete(id: string) {
    return this.repository.delete(id);
  }
}