import { prisma } from "../lib/prisma";

export class StudentRepository {
  async findById(id: string) {
    const now = new Date();

    return prisma.student.findUnique({
      where: { id },
      include: {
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
            status: {
              in: ["OVERDUE", "PENDING"],
            },
            dueDate: {
              lt: now,
            },
          },
        },
      },
    });
  }

  async findByQrCodeTokenHash(tokenHash: string) {
    const now = new Date();

    return prisma.student.findUnique({
      where: {
        qrCodeTokenHash: tokenHash,
      },
      include: {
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
            status: {
              in: ["OVERDUE", "PENDING"],
            },
            dueDate: {
              lt: now,
            },
          },
        },
      },
    });
  }
}