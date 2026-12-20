import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

const tenantWhere = (gymId: string | null) => ({
  assessment: {
    is: {
      student: { is: { gymId } },
      instructor: { is: { gymId } },
    },
  },
});

export class BodyMeasurementRepository {
  async create(data: {
    assessmentId: string;
    chest?: unknown;
    waist?: unknown;
    abdomen?: unknown;
    leftArm?: unknown;
    rightArm?: unknown;
    leftThigh?: unknown;
    rightThigh?: unknown;
    leftCalf?: unknown;
    rightCalf?: unknown;
  }) {
    return prisma.bodyMeasurement.create({ data: data as Prisma.BodyMeasurementUncheckedCreateInput });
  }

  async findByAssessment(assessmentId: string, gymId: string | null) {
    return prisma.bodyMeasurement.findFirst({
      where: { assessmentId, ...tenantWhere(gymId) },
    });
  }

  async update(id: string, gymId: string | null, data: Record<string, unknown>) {
    const result = await prisma.bodyMeasurement.updateMany({
      where: { id, ...tenantWhere(gymId) },
      data: data as Prisma.BodyMeasurementUpdateManyMutationInput,
    });
    if (result.count !== 1) {
      throw new Error("Medidas corporais não encontradas");
    }
    return prisma.bodyMeasurement.findFirst({
      where: { id, ...tenantWhere(gymId) },
    });
  }

  async delete(id: string, gymId: string | null) {
    const result = await prisma.bodyMeasurement.deleteMany({
      where: { id, ...tenantWhere(gymId) },
    });
    if (result.count !== 1) {
      throw new Error("Medidas corporais não encontradas");
    }
  }
}
