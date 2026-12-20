import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { instructorStudentScope } from "../authorization/resource-access";

export class AttendanceRepository {
  async create(studentId: string) {
    return prisma.$transaction(async (tx) => {
      // pg_advisory_xact_lock returns PostgreSQL's void type, which the
      // Prisma PostgreSQL adapter cannot deserialize as a query result.
      // Materialize the lock operation and return a supported scalar instead.
      await tx.$queryRaw`
        WITH advisory_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(
            hashtextextended(${studentId}, 0)
          )
        )
        SELECT 1::int AS locked
        FROM advisory_lock
      `;

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const endOfDay = new Date();
      endOfDay.setHours(23, 59, 59, 999);

      const existingAttendance = await tx.attendance.findFirst({
        where: {
          studentId,
          checkInAt: { gte: startOfDay, lte: endOfDay },
        },
      });

      if (existingAttendance) {
        throw new AppError("Aluno já realizou check-in hoje.", 409);
      }

      return tx.attendance.create({ data: { studentId } });
    });
  }

  async findByStudent(studentId: string) {
    return prisma.attendance.findMany({
      where: { studentId },
      orderBy: { checkInAt: "desc" },
    });
  }

  async countByStudent(studentId: string) {
    return prisma.attendance.count({ where: { studentId } });
  }

  async findTodayAttendance(studentId: string) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    return prisma.attendance.findFirst({
      where: {
        studentId,
        checkInAt: { gte: startOfDay, lte: endOfDay },
      },
    });
  }

  async findToday(instructorUserId?: string, gymId: string | null = null) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    return prisma.attendance.findMany({
      where: {
        checkInAt: { gte: startOfDay, lte: endOfDay },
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
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { checkInAt: "desc" },
    });
  }

  async countToday(instructorUserId?: string, gymId: string | null = null) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    return prisma.attendance.count({
      where: {
        checkInAt: { gte: startOfDay, lte: endOfDay },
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
        day: date.toLocaleDateString("pt-BR", {
          weekday: "short",
        }).replace(".", ""),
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
