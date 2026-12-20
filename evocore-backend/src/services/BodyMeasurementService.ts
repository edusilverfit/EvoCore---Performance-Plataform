import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { BodyMeasurementRepository } from "../repositories/BodyMeasurementRepository";

const measurementFields = [
  "chest", "waist", "abdomen", "leftArm", "rightArm",
  "leftThigh", "rightThigh", "leftCalf", "rightCalf",
] as const;

export class BodyMeasurementService {
  private readonly repository = new BodyMeasurementRepository();

  async create(data: Record<string, unknown>, gymId: string | null) {
    if (typeof data.assessmentId !== "string") {
      throw new AppError("Avaliação obrigatória.", 400, "VALIDATION_ERROR");
    }
    const assessment = await prisma.physicalAssessment.findFirst({
      where: {
        id: data.assessmentId,
        student: { is: { gymId } },
        instructor: { is: { gymId } },
      },
      select: { id: true },
    });
    if (!assessment) {
      throw new AppError("Avaliação não encontrada.", 404, "RESOURCE_NOT_FOUND");
    }

    const existing = await this.repository.findByAssessment(data.assessmentId, gymId);
    if (existing) {
      throw new AppError("Esta avaliação já possui medidas cadastradas", 409, "MEASUREMENT_ALREADY_EXISTS");
    }

    const values: Record<string, unknown> = { assessmentId: data.assessmentId };
    for (const field of measurementFields) {
      if (data[field] !== undefined) values[field] = data[field];
    }
    return this.repository.create(values as Parameters<BodyMeasurementRepository["create"]>[0]);
  }

  async findByAssessment(assessmentId: string, gymId: string | null) {
    return this.repository.findByAssessment(assessmentId, gymId);
  }

  async update(id: string, data: Record<string, unknown>, gymId: string | null) {
    const values: Record<string, unknown> = {};
    for (const field of measurementFields) {
      if (data[field] !== undefined) values[field] = data[field];
    }
    if (Object.keys(values).length === 0) {
      throw new AppError("Informe ao menos uma medida para atualizar.", 400, "VALIDATION_ERROR");
    }
    return this.repository.update(id, gymId, values);
  }

  async delete(id: string, gymId: string | null) {
    return this.repository.delete(id, gymId);
  }
}
