import { prisma } from "../lib/prisma";

const tenantWhere = (gymId: string | null) => ({
  assessment: {
    is: {
      student: { is: { gymId } },
      instructor: { is: { gymId } },
    },
  },
});

export class ProgressPhotoRepository {
  async create(data: {
    assessmentId: string;
    frontPhotoUrl?: string | null;
    leftSidePhotoUrl?: string | null;
    rightSidePhotoUrl?: string | null;
    backPhotoUrl?: string | null;
    notes?: string;
  }) {
    return prisma.progressPhoto.create({ data });
  }

  async findByAssessment(assessmentId: string, gymId: string | null) {
    return prisma.progressPhoto.findFirst({
      where: { assessmentId, ...tenantWhere(gymId) },
    });
  }

  async update(id: string, gymId: string | null, data: Record<string, unknown>) {
    const result = await prisma.progressPhoto.updateMany({
      where: { id, ...tenantWhere(gymId) },
      data,
    });
    if (result.count !== 1) {
      throw new Error("Fotos de progresso não encontradas");
    }
    return prisma.progressPhoto.findFirst({ where: { id, ...tenantWhere(gymId) } });
  }

  async delete(id: string, gymId: string | null) {
    const result = await prisma.progressPhoto.deleteMany({
      where: { id, ...tenantWhere(gymId) },
    });
    if (result.count !== 1) {
      throw new Error("Fotos de progresso não encontradas");
    }
  }
}
