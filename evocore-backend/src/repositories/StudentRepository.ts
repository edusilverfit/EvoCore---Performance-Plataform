// repositories/StudentRepository.ts

import { prisma } from "../lib/prisma";

export class StudentRepository {

  async findById(id: string) {
    return prisma.student.findUnique({
      where: { id }
    });
  }

}