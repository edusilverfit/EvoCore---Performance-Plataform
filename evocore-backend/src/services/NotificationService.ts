import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

type NotificationInput = {
  userId: string;
  sourceKey: string;
  type:
    | "ASSESSMENT_APPOINTMENT"
    | "PAYMENT_DUE"
    | "NEW_STUDENT"
    | "ASSESSMENT_COMPLETED";
  title: string;
  message: string;
  link: string;
};

function formatBrazilDate(date: Date, includeTime = false) {
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    ...(includeTime ? { timeStyle: "short" as const } : {}),
    timeZone: "America/Sao_Paulo",
  });
}

export class NotificationService {
  private async createCurrentNotifications(userId: string, role: string, gymId: string | null): Promise<string[]> {
    const now = new Date();
    const recentSince = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const dueBefore = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const reminderBefore = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const notifications: NotificationInput[] = [];
    const obsoletePaymentSources = new Set<string>();

    const appointments = await prisma.assessmentAppointment.findMany({
      where: {
        status: "SCHEDULED",
        scheduledAt: { gte: now },
        ...(role === "INSTRUCTOR"
          ? { instructor: { userId, gymId }, student: { gymId } }
          : role === "STUDENT"
            ? { student: { userId, gymId }, instructor: { gymId } }
            : { student: { gymId }, instructor: { gymId } }),
      },
      include: { student: { include: { user: { select: { name: true } } } } },
      orderBy: { scheduledAt: "asc" },
      take: 100,
    });

    for (const appointment of appointments) {
      notifications.push({
        userId,
        sourceKey: `appointment:${appointment.id}`,
        type: "ASSESSMENT_APPOINTMENT",
        title: "Avaliação agendada",
        message: `${appointment.student.user.name}: ${formatBrazilDate(appointment.scheduledAt, true)}.`,
        link: "/assessment-agenda",
      });
      if (appointment.scheduledAt <= reminderBefore) {
        notifications.push({
          userId,
          sourceKey: `appointment-reminder:${appointment.id}`,
          type: "ASSESSMENT_APPOINTMENT",
          title: "Lembrete de avaliação",
          message: `${appointment.student.user.name} tem avaliação em breve: ${formatBrazilDate(appointment.scheduledAt, true)}.`,
          link: "/assessment-agenda",
        });
      }
    }

    if (role === "ADMIN") {
      const [payments, students, assessments] = await Promise.all([
        prisma.payment.findMany({
          where: {
            gymId,
            student: { gymId },
            status: { in: ["PENDING", "OVERDUE"] },
            dueDate: { lte: dueBefore },
          },
          include: { student: { include: { user: { select: { name: true } } } } },
          orderBy: { dueDate: "asc" },
          take: 100,
        }),
        prisma.student.findMany({
          where: { gymId, createdAt: { gte: recentSince } },
          include: { user: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
        prisma.physicalAssessment.findMany({
          where: {
            createdAt: { gte: recentSince },
            student: { gymId },
            instructor: { gymId },
          },
          include: { student: { include: { user: { select: { name: true } } } } },
          orderBy: { createdAt: "desc" },
          take: 100,
        }),
      ]);

      for (const payment of payments) {
        const overdue = payment.status === "OVERDUE" || payment.dueDate < now;
        const phase = overdue ? "overdue" : "upcoming";
        obsoletePaymentSources.add(`payment:${payment.id}`);
        obsoletePaymentSources.add(`payment:${payment.id}:${overdue ? "upcoming" : "overdue"}`);
        notifications.push({
          userId,
          sourceKey: `payment:${payment.id}:${phase}`,
          type: "PAYMENT_DUE",
          title: overdue ? "Pagamento atrasado" : "Pagamento próximo",
          message: `${payment.student.user.name}: ${overdue ? "venceu em" : "vence em"} ${formatBrazilDate(payment.dueDate)}.`,
          link: "/students",
        });
      }

      for (const student of students) {
        notifications.push({
          userId,
          sourceKey: `student:${student.id}`,
          type: "NEW_STUDENT",
          title: "Novo aluno cadastrado",
          message: `${student.user.name} foi adicionado à plataforma.`,
          link: "/students",
        });
      }

      for (const assessment of assessments) {
        notifications.push({
          userId,
          sourceKey: `assessment:${assessment.id}`,
          type: "ASSESSMENT_COMPLETED",
          title: "Avaliação registrada",
          message: `Uma nova avaliação foi registrada para ${assessment.student.user.name}.`,
          link: `/students/${assessment.studentId}`,
        });
      }
    }

    if (notifications.length > 0) {
      await prisma.notification.createMany({
        data: notifications,
        skipDuplicates: true,
      });
    }
    if (obsoletePaymentSources.size > 0) {
      await prisma.notification.deleteMany({
        where: {
          userId,
          sourceKey: { in: [...obsoletePaymentSources] },
        },
      });
    }

    // Only return notifications backed by records visible in the current
    // tenant context. This also hides cross-gym notifications persisted
    // before tenant scoping was introduced.
    return notifications.map((notification) => notification.sourceKey);
  }

  async list(userId: string, role: string, gymId: string | null = null) {
    const visibleSourceKeys = await this.createCurrentNotifications(userId, role, gymId);
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId, sourceKey: { in: visibleSourceKeys } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.notification.count({
        where: { userId, readAt: null, sourceKey: { in: visibleSourceKeys } },
      }),
    ]);

    return { notifications, unreadCount };
  }

  async unreadCount(userId: string, role: string, gymId: string | null = null) {
    const visibleSourceKeys = await this.createCurrentNotifications(userId, role, gymId);
    return prisma.notification.count({
      where: { userId, readAt: null, sourceKey: { in: visibleSourceKeys } },
    });
  }

  async markRead(userId: string, id: string) {
    const updated = await prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });

    if (updated.count === 0) {
      const existing = await prisma.notification.findFirst({
        where: { id, userId },
        select: { id: true },
      });
      if (!existing) {
        throw new AppError("Notificação não encontrada.", 404);
      }
    }
  }

  async markAllRead(userId: string) {
    return prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
