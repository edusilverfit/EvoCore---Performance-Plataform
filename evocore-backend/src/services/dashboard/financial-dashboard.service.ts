import { prisma } from "../../lib/prisma";
import { listPaymentReconciliationItems } from "../payment/payment-reconciliation.service";

export async function financialDashboardService(gymId: string | null = null) {
  const now = new Date();

  const firstDayOfMonth = new Date(
    now.getFullYear(),
    now.getMonth(),
    1
  );
  const firstDayOfNextMonth = new Date(
    now.getFullYear(),
    now.getMonth() + 1,
    1
  );

  const [
    payments,
    activeStudents,
    overdueStudents,
    monthlyPayments,
    recentStudents,
    recentAssessments,
    recentPayments,
    newEnrollmentsThisMonth,
    cancellationsThisMonth,
    retentionCohort,
    currentlyActiveEnrollments,
    activeStudentsBeforeMonth,
    activeStudentsCreatedThisMonth,
    paymentReconciliationItems,
  ] = await Promise.all([
    prisma.payment.findMany({ where: { gymId } }),

    prisma.student.count({
      where: {
        active: true,
        gymId,
      },
    }),

    prisma.payment.findMany({
      where: {
        status: "OVERDUE",
        gymId,
      },
      select: {
        studentId: true,
      },
    }),

    prisma.payment.findMany({
      where: {
        status: "PAID",
        gymId,
        paidAt: {
          gte: firstDayOfMonth,
        },
      },
    }),

    prisma.student.findMany({
      take: 5,
      where: { gymId },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        createdAt: true,
        active: true,
        user: {
          select: {
            name: true,
            email: true,
          },
        },
      },
    }),

    prisma.physicalAssessment.findMany({
      take: 5,
      where: { student: { is: { gymId } }, instructor: { is: { gymId } } },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        createdAt: true,
        weight: true,
        student: {
          select: {
            id: true,
            user: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    }),

    prisma.payment.findMany({
      take: 5,
      where: { gymId },
      orderBy: {
        createdAt: "desc",
      },
      select: {
        id: true,
        amount: true,
        status: true,
        dueDate: true,
        createdAt: true,
        student: {
          select: {
            id: true,
            user: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    }),

    prisma.enrollment.count({
      where: {
        gymId,
        createdAt: {
          gte: firstDayOfMonth,
          lt: firstDayOfNextMonth,
        },
      },
    }),

    prisma.enrollment.count({
      where: {
        status: "CANCELLED",
        gymId,
        updatedAt: {
          gte: firstDayOfMonth,
          lt: firstDayOfNextMonth,
        },
      },
    }),

    prisma.enrollment.findMany({
      where: {
        gymId,
        createdAt: {
          lt: firstDayOfMonth,
        },
        startDate: {
          lte: firstDayOfMonth,
        },
        endDate: {
          gte: firstDayOfMonth,
        },
        OR: [
          { status: "ACTIVE" },
          {
            status: "CANCELLED",
            updatedAt: {
              gte: firstDayOfMonth,
            },
          },
          {
            status: "EXPIRED",
            updatedAt: {
              gte: firstDayOfMonth,
            },
          },
        ],
      },
      select: {
        studentId: true,
      },
      distinct: ["studentId"],
    }),

    prisma.enrollment.findMany({
      where: {
        gymId,
        status: "ACTIVE",
        startDate: {
          lte: now,
        },
        endDate: {
          gte: now,
        },
        student: {
          active: true,
        },
      },
      select: {
        studentId: true,
      },
      distinct: ["studentId"],
    }),

    prisma.student.count({
      where: {
        active: true,
        gymId,
        createdAt: {
          lt: firstDayOfMonth,
        },
      },
    }),

    prisma.student.count({
      where: {
        active: true,
        gymId,
        createdAt: {
          gte: firstDayOfMonth,
          lt: firstDayOfNextMonth,
        },
      },
    }),

    listPaymentReconciliationItems(gymId),
  ]);

  const currentlyActiveStudentIds = new Set(
    currentlyActiveEnrollments.map((enrollment) => enrollment.studentId)
  );
  const retainedStudents = retentionCohort.filter((enrollment) =>
    currentlyActiveStudentIds.has(enrollment.studentId)
  ).length;
  const retentionRate = retentionCohort.length
    ? Number(((retainedStudents / retentionCohort.length) * 100).toFixed(1))
    : null;
  const monthlyStudentGrowth = activeStudentsBeforeMonth
    ? Number(
      ((activeStudentsCreatedThisMonth / activeStudentsBeforeMonth) * 100).toFixed(1)
    )
    : null;

  let totalRevenue = 0;
  let receivedRevenue = 0;
  let pendingRevenue = 0;
  let overdueRevenue = 0;
  let monthlyRevenue = 0;

  for (const payment of payments) {
    const amount = Number(payment.amount);

    // Cancelled invoices are historical records, not collectible revenue.
    if (payment.status !== "CANCELLED" && payment.status !== "REFUNDED") {
      totalRevenue += amount;
    }

    if (payment.status === "PAID") {
      receivedRevenue += amount;
    }

    if (payment.status === "PENDING") {
      pendingRevenue += amount;
    }

    if (payment.status === "OVERDUE") {
      overdueRevenue += amount;
    }
  }

  for (const payment of monthlyPayments) {
    monthlyRevenue += Number(payment.amount);
  }

  const delinquentStudents =
    new Set(
      overdueStudents.map(
        (student) => student.studentId
      )
    ).size;

  const monthNames = [
    "Jan",
    "Fev",
    "Mar",
    "Abr",
    "Mai",
    "Jun",
    "Jul",
    "Ago",
    "Set",
    "Out",
    "Nov",
    "Dez",
  ];

  const sixMonthsAgo = new Date(
    now.getFullYear(),
    now.getMonth() - 5,
    1
  );

  const paidPayments = await prisma.payment.findMany({
    where: {
      status: "PAID",
      gymId,
      paidAt: {
        gte: sixMonthsAgo,
        lte: now,
      },
    },
    select: {
      amount: true,
      paidAt: true,
    },
  });

  const revenueMap = new Map<string, number>();

  for (const payment of paidPayments) {
    if (!payment.paidAt) continue;

    const key = `${payment.paidAt.getFullYear()}-${payment.paidAt.getMonth()}`;

    const amount = Number(payment.amount);

    revenueMap.set(
      key,
      (revenueMap.get(key) || 0) + amount
    );
  }

  const monthlyRevenueHistory = Array.from(
    { length: 6 },
    (_, index) => {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - 5 + index,
        1
      );

      const key = `${date.getFullYear()}-${date.getMonth()}`;

      return {
        month: monthNames[date.getMonth()],
        revenue: revenueMap.get(key) || 0,
      };
    }
  );

  return {
    totalRevenue,
    receivedRevenue,
    pendingRevenue,
    overdueRevenue,
    monthlyRevenue,
    activeStudents,
    delinquentStudents,
    recentStudents,
    recentAssessments,
    recentPayments,
    retentionRate,
    newEnrollmentsThisMonth,
    cancellationsThisMonth,
    monthlyStudentGrowth,
    monthlyRevenueHistory,
    paymentReconciliationItems,
  };
}