import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { instructorStudentScope } from "../authorization/resource-access";

function getDayRange() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  return { gte: startOfDay, lte: endOfDay };
}

export class AttendanceRepository {
  async create(studentId: string, gymId: string) {
    return prisma.$transaction(async (tx) => {
      // Lock the student row so a concurrent gym reassignment cannot occur
      // between tenant validation and attendance creation.
      const scopedStudent = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM students
        WHERE id = ${studentId} AND "gymId" = ${gymId}
        FOR UPDATE
      `;

      if (scopedStudent.length === 0) {
        throw new AppError("Aluno não encontrado.", 404);
      }

      await tx.$queryRaw`
        WITH advisory_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${gymId + ":" + studentId}, 0))
        )
        SELECT 1::int AS locked
        FROM advisory_lock
      `;

      const existingAttendance = await tx.attendance.findFirst({
        where: {
          studentId,
          gymId,
          student: { is: { gymId } },
          checkInAt: getDayRange(),
        },
      });

      if (existingAttendance) {
        throw new AppError("Aluno já realizou check-in hoje.", 409);
      }

      return tx.attendance.create({ data: { studentId, gymId } });
    });
  }

  async findByStudent(studentId: string, gymId: string) {
    return prisma.attendance.findMany({
      where: { studentId, gymId, student: { is: { gymId } } },
      orderBy: { checkInAt: "desc" },
    });
  }

  async countByStudent(studentId: string, gymId: string) {
    return prisma.attendance.count({
      where: { studentId, gymId, student: { is: { gymId } } },
    });
  }

  async findTodayAttendance(studentId: string, gymId: string) {
    return prisma.attendance.findFirst({
      where: {
        studentId,
        gymId,
        student: { is: { gymId } },
        checkInAt: getDayRange(),
      },
    });
  }

  async findToday(instructorUserId?: string, gymId: string | null = null) {
    return prisma.attendance.findMany({
      where: {
        gymId,
        checkInAt: getDayRange(),
        student: {
          is: {
            gymId,
            ...(instructorUserId ? instructorStudentScope(instructorUserId, gymId) : {}),
          },
        },
      },
      include: {
        student: {
          select: {
            id: true,
            active: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
      orderBy: { checkInAt: "desc" },
    });
  }

  async countToday(instructorUserId?: string, gymId: string | null = null) {
    return prisma.attendance.count({
      where: {
        gymId,
        checkInAt: getDayRange(),
        student: {
          is: {
            gymId,
            ...(instructorUserId ? instructorStudentScope(instructorUserId, gymId) : {}),
          },
        },
      },
    });
  }

  async getLastSevenDays(instructorUserId?: string, gymId: string | null = null) {
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    startDate.setDate(startDate.getDate() - 6);

    const attendances = await prisma.attendance.findMany({
      where: {
        gymId,
        checkInAt: { gte: startDate },
        student: {
          is: {
            gymId,
            ...(instructorUserId ? instructorStudentScope(instructorUserId, gymId) : {}),
          },
        },
      },
      select: { checkInAt: true },
    });

    const result = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + index);

      return {
        date: date.toISOString().slice(0, 10),
        day: date.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", ""),
        attendances: 0,
      };
    });

    for (const attendance of attendances) {
      const date = new Date(attendance.checkInAt);
      const dateKey = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");

      const day = result.find((item) => item.date === dateKey);
      if (day) day.attendances++;
    }

    return result;
  }
}
