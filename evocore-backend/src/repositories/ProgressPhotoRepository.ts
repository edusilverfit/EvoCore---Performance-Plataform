import { prisma } from "../lib/prisma";

export class ProgressPhotoRepository {

  async create(data: any) {
    return prisma.progressPhoto.create({
      data
    });
  }

  async findByAssessment(
    assessmentId: string
  ) {
    return prisma.progressPhoto.findUnique({
      where: {
        assessmentId
      }
    });
  }

  async update(
    id: string,
    data: any
  ) {
    return prisma.progressPhoto.update({
      where: {
        id
      },
      data
    });
  }

  async delete(id: string) {
    return prisma.progressPhoto.delete({
      where: {
        id
      }
    });
  }
}