import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { ProgressPhotoRepository } from "../repositories/ProgressPhotoRepository";

export class ProgressPhotoService {

  private readonly repository =
    new ProgressPhotoRepository();

  async create(data: {
    assessmentId: string;

    frontPhotoUrl?: string | null;
    leftSidePhotoUrl?: string | null;
    rightSidePhotoUrl?: string | null;
    backPhotoUrl?: string | null;

    notes?: string;
  }) {

    const assessment =
      await prisma.physicalAssessment.findUnique({
        where: {
          id: data.assessmentId
        }
      });

    if (!assessment) {
      throw new AppError(
        "Avaliação não encontrada",
        404
      );
    }

    return prisma.progressPhoto.upsert({

      where: {
        assessmentId: data.assessmentId
      },

      update: {

        frontPhotoUrl:
          data.frontPhotoUrl,

        leftSidePhotoUrl:
          data.leftSidePhotoUrl,

        rightSidePhotoUrl:
          data.rightSidePhotoUrl,

        backPhotoUrl:
          data.backPhotoUrl,

        notes:
          data.notes
      },

      create: {

        assessmentId:
          data.assessmentId,

        frontPhotoUrl:
          data.frontPhotoUrl,

        leftSidePhotoUrl:
          data.leftSidePhotoUrl,

        rightSidePhotoUrl:
          data.rightSidePhotoUrl,

        backPhotoUrl:
          data.backPhotoUrl,

        notes:
          data.notes
      }
    });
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

    return this.repository.delete(
      id
    );
  }
}