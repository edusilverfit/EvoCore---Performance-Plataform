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

  async findById(id: string, gymId: string | null = null) {

    return prisma.physicalAssessment.findFirst({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
      include: {
        measurements: true,
        photos: true
      }
    });
  }

  async findByStudent(studentId: string, gymId: string | null = null) {

    return prisma.physicalAssessment.findMany({
      where: { studentId, student: { is: { gymId } }, instructor: { is: { gymId } } },

      include: {
        measurements: true,
        photos: true
      },

      orderBy: {
        createdAt: "desc"
      }
    });
  }

  async delete(id: string, gymId: string | null = null) {
    const assessment = await prisma.physicalAssessment.findFirst({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
    });
    if (!assessment) return null;
    await prisma.physicalAssessment.deleteMany({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
    });
    return assessment;
  }
}