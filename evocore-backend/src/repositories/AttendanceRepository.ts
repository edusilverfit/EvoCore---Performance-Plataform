import { prisma } from "../lib/prisma";

export class AttendanceRepository {

  async create(studentId: string) {
    return prisma.attendance.create({
      data: {
        studentId
      }
    });
  }

  async findByStudent(studentId: string) {
    return prisma.attendance.findMany({
      where: {
        studentId
      },
      orderBy: {
        checkInAt: "desc"
      }
    });
  }

  async countByStudent(studentId: string) {
    return prisma.attendance.count({
      where: {
        studentId
      }
    });
  }

  async findTodayAttendance(
  studentId: string
) {

  const startOfDay = new Date();
  startOfDay.setHours(0,0,0,0);

  const endOfDay = new Date();
  endOfDay.setHours(23,59,59,999);

  return prisma.attendance.findFirst({
    where: {
      studentId,
      checkInAt: {
        gte: startOfDay,
        lte: endOfDay
      }
    }
  });
}

async findToday() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  return prisma.attendance.findMany({
    where: {
      checkInAt: {
        gte: startOfDay,
        lte: endOfDay
      }
    },
    include: {
      student: {
        include: {
          user: true
        }
      }
    },
    orderBy: {
      checkInAt: "desc"
    }
  });
}

async countToday() {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date();
  endOfDay.setHours(23, 59, 59, 999);

  return prisma.attendance.count({
    where: {
      checkInAt: {
        gte: startOfDay,
        lte: endOfDay
      }
    }
  });
}
}