import { prisma } from "../lib/prisma";
import { BodyMeasurementRepository }
from "../repositories/BodyMeasurementRepository";

export class BodyMeasurementService {

  private repository =
    new BodyMeasurementRepository();

  async create(data: any) {

    const assessment =
      await prisma.physicalAssessment.findUnique({
        where: {
          id: data.assessmentId
        }
      });

    if (!assessment) {
      throw new Error(
        "Avaliação não encontrada"
      );
    }

    const existingMeasurement =
      await prisma.bodyMeasurement.findUnique({
        where: {
          assessmentId:
            data.assessmentId
        }
      });

    if (existingMeasurement) {
      throw new Error(
        "Esta avaliação já possui medidas cadastradas"
      );
    }

    return this.repository.create(data);
  }

  async findByAssessment(
    assessmentId: string
  ) {
    return this.repository.findByAssessment(
      assessmentId
    );
  }

  async update(
    id: string,
    data: any
  ) {
    return this.repository.update(
      id,
      data
    );
  }

  async delete(id: string) {
    return this.repository.delete(id);
  }
}