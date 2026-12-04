import { prisma } from "../lib/prisma";

export class BodyMeasurementRepository {

  async create(data: any) {
    return prisma.bodyMeasurement.create({
      data
    });
  }

  async findByAssessment(
    assessmentId: string
  ) {
    return prisma.bodyMeasurement.findUnique({
      where: {
        assessmentId
      }
    });
  }

  async update(
    id: string,
    data: any
  ) {
    return prisma.bodyMeasurement.update({
      where: {
        id
      },
      data
    });
  }

  async delete(id: string) {
    return prisma.bodyMeasurement.delete({
      where: {
        id
      }
    });
  }
}