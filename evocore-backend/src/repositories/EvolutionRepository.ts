import { prisma } from "../lib/prisma";

export class EvolutionRepository {

  async getAssessmentsByStudent(
    studentId: string
  ) {

    return prisma.physicalAssessment.findMany({

      where: {
        studentId
      },

      orderBy: {
        createdAt: "asc"
      },

      include: {
        measurements: true,
        photos: true
      }
    });
  }

  async getAttendancesByStudent(
    studentId: string
  ) {

    return prisma.attendance.findMany({

      where: {
        studentId
      },

      orderBy: {
        checkInAt: "asc"
      }
    });
  }

}