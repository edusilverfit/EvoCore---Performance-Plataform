import { prisma }  from "../lib/prisma";

export class AssessmentRepository {

  async create(data: {
    studentId: string;
    instructorId: string;
    weight?: number;
    height?: number;
    bodyFatPercentage?: number;
    muscleMass?: number;
    bmi?: number | null;
    observations?: string;
  }) {

    return prisma.physicalAssessment.create({
      data
    });
  }

  async findById(id: string) {

    return prisma.physicalAssessment.findUnique({
      where: {
        id
      },
      include: {
        measurements: true,
        photos: true
      }
    });
  }

  async findByStudent(studentId: string) {

    return prisma.physicalAssessment.findMany({
      where: {
        studentId
      },

      include: {
        measurements: true,
        photos: true
      },

      orderBy: {
        createdAt: "desc"
      }
    });
  }

  async delete(id: string) {

    return prisma.physicalAssessment.delete({
      where: {
        id
      }
    });
  }
}