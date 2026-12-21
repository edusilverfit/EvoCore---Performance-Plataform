import { AppError } from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

export async function getStudentPortalService(userId: string, gymId: string | null) {
  if (!gymId) {
    throw new AppError(
      "Esta conta não está vinculada a uma academia.",
      403,
      "GYM_NOT_ASSOCIATED"
    );
  }

  // Bind the portal to both the authenticated identity and the tenant context
  // resolved by authMiddleware from the database.
  const student = await prisma.student.findFirst({
    where: { userId, gymId },
    select: {
      id: true,
      gymId: true,
      active: true,
      user: {
        select: { name: true, email: true, active: true },
      },
      enrollments: {
        where: {
          gymId,
          student: { is: { gymId } },
          plan: { is: { gymId } },
          status: { in: ["ACTIVE", "PENDING"] },
        },
        include: { plan: { select: { name: true, price: true, durationMonths: true } } },
        orderBy: { endDate: "desc" },
      },
      payments: {
        where: {
          gymId,
          student: { is: { gymId } },
          OR: [
            { enrollmentId: null },
            { enrollment: { is: { gymId } } },
          ],
        },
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
        where: { student: { is: { gymId } } },
        orderBy: { checkInAt: "desc" },
        take: 10,
        select: { id: true, checkInAt: true },
      },
      workouts: {
        where: {
          student: { is: { gymId } },
          instructor: { is: { gymId } },
        },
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
                where: { student: { is: { gymId } } },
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
        where: {
          student: { is: { gymId } },
          instructor: { is: { gymId } },
        },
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
    },
  });

  if (!student) {
    throw new AppError("Perfil de aluno não encontrado.", 404, "STUDENT_PROFILE_NOT_FOUND");
  }

  const now = new Date();
  const [totalAttendances, totalAssessments, totalPayments, overduePayments] =
    await Promise.all([
      prisma.attendance.count({
        where: { studentId: student.id, student: { is: { gymId } } },
      }),
      prisma.physicalAssessment.count({
        where: {
          studentId: student.id,
          student: { is: { gymId } },
          instructor: { is: { gymId } },
        },
      }),
      prisma.payment.count({
        where: { studentId: student.id, gymId, student: { is: { gymId } } },
      }),
      prisma.payment.count({
        where: {
          studentId: student.id,
          gymId,
          student: { is: { gymId } },
          OR: [
            { status: "OVERDUE" },
            { status: "PENDING", dueDate: { lt: now } },
          ],
        },
      }),
    ]);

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
      totalAttendances,
      totalAssessments,
      totalPayments,
      overduePayments,
    },
  };
}
