import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

export async function getStudentPortalService(userId: string) {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: {
      id: true,
      active: true,
      user: {
        select: { name: true, email: true, active: true },
      },
      enrollments: {
        where: { status: { in: ["ACTIVE", "PENDING"] } },
        include: { plan: { select: { name: true, price: true, durationMonths: true } } },
        orderBy: { endDate: "desc" },
      },
      payments: {
        orderBy: { dueDate: "desc" },
        take: 12,
        select: {
          id: true,
          amount: true,
          dueDate: true,
          paidAt: true,
          status: true,
          enrollment: { select: { plan: { select: { name: true } } } },
          checkoutAttempts: {
            where: { provider: "MERCADO_PAGO" },
            orderBy: { createdAt: "desc" },
            take: 1,
            select: {
              checkoutUrl: true,
              providerStatus: true,
            },
          },
        },
      },
      attendance: {
        orderBy: { checkInAt: "desc" },
        take: 10,
        select: { id: true, checkInAt: true },
      },
      workouts: {
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true,
          name: true,
          category: true,
          goal: true,
          phase: true,
          startDate: true,
          endDate: true,
          durationWeeks: true,
          frequencyPerWeek: true,
          exercises: {
            orderBy: { exerciseOrder: "asc" },
            select: {
              id: true,
              exerciseName: true,
              sets: true,
              repetitions: true,
              restSeconds: true,
              weight: true,
              executionNotes: true,
              performances: {
                orderBy: { performedAt: "desc" },
                take: 3,
                select: {
                  id: true,
                  performedAt: true,
                  setsCompleted: true,
                  repetitionsCompleted: true,
                  weight: true,
                  perceivedExertion: true,
                },
              },
            },
          },
        },
      },
      assessments: {
        orderBy: { createdAt: "desc" },
        take: 5,
        select: {
          id: true,
          createdAt: true,
          weight: true,
          height: true,
          bodyFatPercentage: true,
          muscleMass: true,
          bmi: true,
          observations: true,
          measurements: true,
        },
      },
      _count: {
        select: { attendance: true, assessments: true, payments: true },
      },
    },
  });

  if (!student) {
    throw new AppError("Perfil de aluno não encontrado.", 404, "STUDENT_PROFILE_NOT_FOUND");
  }

  const now = new Date();
  const overduePayments = await prisma.payment.count({
    where: {
      studentId: student.id,
      OR: [
        { status: "OVERDUE" },
        { status: "PENDING", dueDate: { lt: now } },
      ],
    },
  });

  return {
    student: {
      id: student.id,
      name: student.user.name,
      email: student.user.email,
      active: student.active && student.user.active,
    },
    activeEnrollment: student.enrollments.find((enrollment) => enrollment.status === "ACTIVE") ?? null,
    pendingEnrollment: student.enrollments.find((enrollment) => enrollment.status === "PENDING") ?? null,
    workouts: student.workouts,
    assessments: student.assessments,
    payments: student.payments.map((payment) => {
      const latestCheckout = payment.checkoutAttempts[0];
      const checkoutIsOpen =
        latestCheckout?.providerStatus &&
        ["created", "processing", "action_required"].includes(
          latestCheckout.providerStatus.toLowerCase()
        );

      return {
        id: payment.id,
        amount: payment.amount,
        dueDate: payment.dueDate,
        paidAt: payment.paidAt,
        status: payment.status,
        enrollment: payment.enrollment,
        checkoutUrl: checkoutIsOpen ? latestCheckout.checkoutUrl : null,
      };
    }),
    attendance: student.attendance,
    metrics: {
      totalAttendances: student._count.attendance,
      totalAssessments: student._count.assessments,
      totalPayments: student._count.payments,
      overduePayments,
    },
  };
}
