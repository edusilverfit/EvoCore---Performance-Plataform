import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

type SearchRole = "ADMIN" | "INSTRUCTOR";

export async function searchStudent(
  query: string,
  role: SearchRole,
  requestedLimit = 10
) {
  const limit = Math.max(1, Math.min(20, requestedLimit));
  const nameFilter = {
    contains: query,
    mode: "insensitive" as const,
  };

  if (role === "ADMIN") {
    const students = await prisma.student.findMany({
      where: {
        OR: [
          { user: { is: { name: nameFilter } } },
          {
            user: {
              is: {
                email: {
                  contains: query,
                  mode: "insensitive",
                },
              },
            },
          },
        ],
      },
      take: limit,
      orderBy: { user: { name: "asc" } },
      select: {
        id: true,
        active: true,
        user: {
          select: {
            name: true,
            email: true,
            active: true,
          },
        },
      },
    });

    return students.map((student) => ({
      id: student.id,
      name: student.user.name,
      email: student.user.email,
      active: student.active && student.user.active,
    }));
  }

  const students = await prisma.student.findMany({
    where: {
      active: true,
      user: {
        is: {
          active: true,
          name: nameFilter,
        },
      },
    },
    take: limit,
    orderBy: { user: { name: "asc" } },
    select: {
      id: true,
      user: {
        select: {
          name: true,
        },
      },
    },
  });

  return students.map((student) => ({
    id: student.id,
    name: student.user.name,
  }));
}

export async function listDelinquentStudents(now = new Date()) {
  const overduePayments = await prisma.payment.findMany({
    where: {
      status: { in: ["PENDING", "OVERDUE"] },
      dueDate: { lt: now },
    },
    orderBy: { dueDate: "asc" },
    select: {
      studentId: true,
      amount: true,
      dueDate: true,
      student: {
        select: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  const grouped = new Map<
    string,
    {
      studentId: string;
      name: string;
      email: string;
      overduePayments: number;
      amountDueCents: number;
      oldestDueDate: Date;
    }
  >();

  for (const payment of overduePayments) {
    const existing = grouped.get(payment.studentId);
    const amountCents = Math.round(Number(payment.amount) * 100);

    if (existing) {
      existing.overduePayments += 1;
      existing.amountDueCents += amountCents;
      continue;
    }

    grouped.set(payment.studentId, {
      studentId: payment.studentId,
      name: payment.student.user.name,
      email: payment.student.user.email,
      overduePayments: 1,
      amountDueCents: amountCents,
      oldestDueDate: payment.dueDate,
    });
  }

  return [...grouped.values()]
    .map(({ amountDueCents, ...student }) => ({
      ...student,
      amountDue: Number((amountDueCents / 100).toFixed(2)),
    }))
    .sort((left, right) => right.amountDue - left.amountDue);
}

export async function listInactiveStudents(limit = 100) {
  const students = await prisma.student.findMany({
    where: {
      OR: [
        { active: false },
        { user: { is: { active: false } } },
      ],
    },
    take: Math.max(1, Math.min(100, limit)),
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      active: true,
      updatedAt: true,
      user: {
        select: {
          name: true,
          email: true,
          active: true,
        },
      },
    },
  });

  return students.map((student) => ({
    id: student.id,
    name: student.user.name,
    email: student.user.email,
    active: student.active && student.user.active,
    inactiveReasons: [
      ...(!student.active ? ["STUDENT_DISABLED"] : []),
      ...(!student.user.active ? ["USER_DISABLED"] : []),
    ],
    updatedAt: student.updatedAt,
  }));
}
