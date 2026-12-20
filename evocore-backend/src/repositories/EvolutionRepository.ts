import { prisma } from "../lib/prisma";

export class EvolutionRepository {

  async getAssessmentsByStudent(
    studentId: string,
    gymId: string | null = null
  ) {

    return prisma.physicalAssessment.findMany({

      where: {
        studentId,
        student: { is: { gymId } },
        instructor: { is: { gymId } },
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
    studentId: string,
    gymId: string | null = null
  ) {

    return prisma.attendance.findMany({

      where: {
        studentId,
        student: { is: { gymId } },
      },

      orderBy: {
        checkInAt: "asc"
      }
    });
  }

}