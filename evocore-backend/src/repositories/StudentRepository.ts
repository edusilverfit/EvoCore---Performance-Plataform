import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";

const studentAccessInclude = (now: Date) => ({
  user: {
    select: {
      id: true,
      name: true,
      email: true,
      active: true,
    },
  },
  enrollments: {
    select: {
      status: true,
      startDate: true,
      endDate: true,
    },
  },
  payments: {
    where: {
      status: { in: ["OVERDUE", "PENDING"] },
      dueDate: { lt: now },
    },
  },
} satisfies Prisma.StudentInclude);

export class StudentRepository {
  async findById(id: string, gymId: string) {
    return prisma.student.findFirst({
      where: { id, gymId },
      include: studentAccessInclude(new Date()),
    });
  }

  async findByQrCodeTokenHash(tokenHash: string, gymId: string) {
    return prisma.student.findFirst({
      where: { qrCodeTokenHash: tokenHash, gymId },
      include: studentAccessInclude(new Date()),
    });
  }
}
