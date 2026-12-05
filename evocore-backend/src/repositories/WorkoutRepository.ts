import { prisma } from "../lib/prisma";
import type { Prisma, WorkoutCategory } from "@prisma/client";

export class WorkoutRepository {

  async create(data: {
    studentId: string;
    instructorId: string;
    name: string;
    category: WorkoutCategory;
    notes?: string;
  }, transaction?: Prisma.TransactionClient) {
    const client = transaction ?? prisma;
    return client.workout.create({
      data
    });
  }

  async findAll() {
    return prisma.workout.findMany({
      include: {
        student: {
          include: {
            user: true
          }
        },
        instructor: {
          include: {
            user: true
          }
        }
      }
    });
  }

  async findById(id: string) {
    return prisma.workout.findUnique({
      where: { id },
      include: {
        exercises: true
      }
    });
  }

  async delete(id: string) {
    return prisma.workout.delete({
      where: { id }
    });
  }
}