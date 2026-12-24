import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { instructorStudentScope } from "../authorization/resource-access";
import { addCalendarDays, dateKey, getCalendarDate, getZonedDayRange, zonedDateTimeToUtc } from "../utils/gym-timezone";

export class AttendanceRepository {
  async create(studentId: string, gymId: string) {
    return prisma.$transaction(async (tx) => {
      const scopedStudent = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM students
        WHERE id = ${studentId} AND "gymId" = ${gymId}
        FOR UPDATE
      `;
      if (scopedStudent.length === 0) throw new AppError("Aluno não encontrado.", 404);
      await tx.$queryRaw`
        WITH advisory_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(hashtextextended(${gymId + ":" + studentId}, 0))
        )
        SELECT 1::int AS locked FROM advisory_lock
      `;
      const gym = await tx.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
      if (!gym) throw new AppError("Academia não encontrada.", 404);
      const existingAttendance = await tx.attendance.findFirst({
        where: { studentId, gymId, student: { is: { gymId } }, checkInAt: getZonedDayRange(new Date(), gym.timezone) },
      });
      if (existingAttendance) throw new AppError("Aluno já realizou check-in hoje.", 409);
      return tx.attendance.create({ data: { studentId, gymId } });
    });
  }

  async findByStudent(studentId: string, gymId: string) {
    return prisma.attendance.findMany({ where: { studentId, gymId, student: { is: { gymId } } }, orderBy: { checkInAt: "desc" } });
  }

  async countByStudent(studentId: string, gymId: string) {
    return prisma.attendance.count({ where: { studentId, gymId, student: { is: { gymId } } } });
  }

  async findTodayAttendance(studentId: string, gymId: string) {
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    if (!gym) throw new AppError("Academia não encontrada.", 404);
    return prisma.attendance.findFirst({
      where: { studentId, gymId, student: { is: { gymId } }, checkInAt: getZonedDayRange(new Date(), gym.timezone) },
    });
  }

  async findToday(instructorUserId?: string, gymId: string | null = null) {
    if (!gymId) throw new AppError("Academia não selecionada.", 403, "GYM_CONTEXT_REQUIRED");
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    if (!gym) throw new AppError("Academia não encontrada.", 404);
    return prisma.attendance.findMany({
      where: {
        gymId, checkInAt: getZonedDayRange(new Date(), gym.timezone),
        student: { is: { gymId, ...(instructorUserId ? instructorStudentScope(instructorUserId, gymId) : {}) } },
      },
      include: { student: { select: { id: true, active: true, user: { select: { id: true, name: true, email: true } } } } },
      orderBy: { checkInAt: "desc" },
    });
  }

  async countToday(instructorUserId?: string, gymId: string | null = null) {
    if (!gymId) throw new AppError("Academia não selecionada.", 403, "GYM_CONTEXT_REQUIRED");
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    if (!gym) throw new AppError("Academia não encontrada.", 404);
    return prisma.attendance.count({
      where: {
        gymId, checkInAt: getZonedDayRange(new Date(), gym.timezone),
        student: { is: { gymId, ...(instructorUserId ? instructorStudentScope(instructorUserId, gymId) : {}) } },
      },
    });
  }

  async getLastSevenDays(instructorUserId?: string, gymId: string | null = null) {
    if (!gymId) throw new AppError("Academia não selecionada.", 403, "GYM_CONTEXT_REQUIRED");
    const gym = await prisma.gym.findUnique({ where: { id: gymId }, select: { timezone: true } });
    if (!gym) throw new AppError("Academia não encontrada.", 404);
    const timeZone = gym.timezone;
    const today = getCalendarDate(new Date(), timeZone);
    const firstDay = addCalendarDays(today, -6);
    const endExclusive = zonedDateTimeToUtc(addCalendarDays(today, 1), timeZone);
    const start = zonedDateTimeToUtc(firstDay, timeZone);
    const attendances = await prisma.attendance.findMany({
      where: {
        gymId, checkInAt: { gte: start, lt: endExclusive },
        student: { is: { gymId, ...(instructorUserId ? instructorStudentScope(instructorUserId, gymId) : {}) } },
      },
      select: { checkInAt: true },
    });
    const result = Array.from({ length: 7 }, (_, index) => {
      const calendarDay = addCalendarDays(firstDay, index);
      const noonUtc = new Date(Date.UTC(calendarDay.year, calendarDay.month - 1, calendarDay.day, 12));
      return {
        date: dateKey(calendarDay),
        day: new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short" }).format(noonUtc).replace(".", ""),
        attendances: 0,
      };
    });
    for (const attendance of attendances) {
      const key = dateKey(getCalendarDate(attendance.checkInAt, timeZone));
      const day = result.find((item) => item.date === key);
      if (day) day.attendances++;
    }
    return result;
  }
}
