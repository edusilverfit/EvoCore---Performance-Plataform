import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { ProgressPhotoRepository } from "../repositories/ProgressPhotoRepository";

const photoFields = [
  "frontPhotoUrl", "leftSidePhotoUrl", "rightSidePhotoUrl", "backPhotoUrl", "notes",
] as const;

export class ProgressPhotoService {
  private readonly repository = new ProgressPhotoRepository();

  async create(data: Record<string, unknown>, gymId: string | null) {
    if (typeof data.assessmentId !== "string") {
      throw new AppError("Avaliação obrigatória.", 400, "VALIDATION_ERROR");
    }

    return prisma.$transaction(async (tx) => {
      const assessment = await tx.physicalAssessment.findFirst({
        where: {
          id: data.assessmentId as string,
          student: { is: { gymId } },
          instructor: { is: { gymId } },
        },
        select: { id: true },
      });
      if (!assessment) {
        throw new AppError("Avaliação não encontrada.", 404, "RESOURCE_NOT_FOUND");
      }

      const values: Record<string, unknown> = {};
      for (const field of photoFields) {
        if (data[field] !== undefined) values[field] = data[field];
      }

      const existing = await tx.progressPhoto.findFirst({
        where: { assessmentId: assessment.id },
      });
      if (existing) {
        await tx.progressPhoto.update({
          where: { id: existing.id },
          data: values,
        });
        return tx.progressPhoto.findUnique({ where: { id: existing.id } });
      }
      return tx.progressPhoto.create({
        data: { assessmentId: assessment.id, ...values },
      });
    });
  }

  async findByAssessment(assessmentId: string, gymId: string | null) {
    return this.repository.findByAssessment(assessmentId, gymId);
  }

  async update(id: string, data: Record<string, unknown>, gymId: string | null) {
    const values: Record<string, unknown> = {};
    for (const field of photoFields) {
      if (data[field] !== undefined) values[field] = data[field];
    }
    if (Object.keys(values).length === 0) {
      throw new AppError("Informe ao menos um campo para atualizar.", 400, "VALIDATION_ERROR");
    }
    return this.repository.update(id, gymId, values);
  }

  async delete(id: string, gymId: string | null) {
    return this.repository.delete(id, gymId);
  }
}
