import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";

type CreateAppointmentInput = {
  studentId: string;
  instructorId: string;
  scheduledAt: string;
  durationMinutes: number;
  notes?: string;
};

const appointmentInclude = {
  student: {
    select: {
      id: true,
      user: { select: { id: true, name: true } },
    },
  },
  instructor: {
    select: {
      id: true,
      user: { select: { id: true, name: true } },
    },
  },
} as const;

function formatScheduledAt(date: Date) {
  return date.toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "America/Sao_Paulo",
  });
}

export class AssessmentAppointmentService {
  async list(from?: string, to?: string) {
    const where: {
      scheduledAt?: { gte?: Date; lt?: Date };
    } = {};

    if (from || to) {
      const start = from ? new Date(from) : undefined;
      const end = to ? new Date(to) : undefined;

      if (
        (start && Number.isNaN(start.getTime())) ||
        (end && Number.isNaN(end.getTime())) ||
        (start && end && start >= end)
      ) {
        throw new AppError("Período inválido para a agenda.", 400);
      }

      where.scheduledAt = {
        ...(start ? { gte: start } : {}),
        ...(end ? { lt: end } : {}),
      };
    }

    return prisma.assessmentAppointment.findMany({
      where,
      include: appointmentInclude,
      orderBy: { scheduledAt: "asc" },
    });
  }

  async create(input: CreateAppointmentInput, creatorUserId: string) {
    const scheduledAt = new Date(input.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      throw new AppError("Escolha uma data futura para a avaliação.", 400);
    }

    const [student, instructor] = await Promise.all([
      prisma.student.findUnique({
        where: { id: input.studentId },
        include: { user: { select: { id: true, name: true, active: true } } },
      }),
      prisma.instructor.findUnique({
        where: { id: input.instructorId },
        include: { user: { select: { id: true, name: true, active: true } } },
      }),
    ]);

    if (!student || !student.active || !student.user.active) {
      throw new AppError("O aluno selecionado não está ativo.", 400);
    }
    if (!instructor || !instructor.user.active) {
      throw new AppError("O instrutor selecionado não está ativo.", 400);
    }

    const scheduledLabel = formatScheduledAt(scheduledAt);
    const recipients = new Set([
      creatorUserId,
      student.user.id,
      instructor.user.id,
    ]);

    return prisma.$transaction(async (transaction) => {
      const appointment = await transaction.assessmentAppointment.create({
        data: {
          studentId: input.studentId,
          instructorId: input.instructorId,
          scheduledAt,
          durationMinutes: input.durationMinutes,
          notes: input.notes,
        },
        include: appointmentInclude,
      });

      await transaction.notification.createMany({
        data: [...recipients].map((userId) => ({
          userId,
          sourceKey: `appointment:${appointment.id}`,
          type: "ASSESSMENT_APPOINTMENT",
          title: "Avaliação agendada",
          message: `${student.user.name} tem uma avaliação marcada para ${scheduledLabel}.`,
          link: "/assessment-agenda",
        })),
        skipDuplicates: true,
      });

      return appointment;
    });
  }

  async updateStatus(
    id: string,
    status: "COMPLETED" | "CANCELLED",
    actorUserId: string
  ) {
    const appointment = await prisma.assessmentAppointment.findUnique({
      where: { id },
      include: {
        student: { include: { user: { select: { id: true, name: true } } } },
        instructor: { include: { user: { select: { id: true } } } },
      },
    });
    if (!appointment) {
      throw new AppError("Agendamento não encontrado.", 404);
    }
    if (appointment.status !== "SCHEDULED") {
      throw new AppError("Este agendamento já foi finalizado.", 409);
    }

    const admins = await prisma.user.findMany({
      where: { role: "ADMIN", active: true },
      select: { id: true },
    });
    const recipients = new Set([
      actorUserId,
      appointment.student.user.id,
      appointment.instructor.user.id,
      ...admins.map((user) => user.id),
    ]);

    return prisma.$transaction(async (transaction) => {
      const updatedAppointment = await transaction.assessmentAppointment.update({
        where: { id },
        data: { status },
        include: appointmentInclude,
      });

      await transaction.notification.updateMany({
        where: {
          sourceKey: {
            in: [`appointment:${id}`, `appointment-reminder:${id}`],
          },
        },
        data: { readAt: new Date() },
      });

      await transaction.notification.createMany({
        data: [...recipients].map((userId) => ({
          userId,
          sourceKey: `appointment-status:${id}:${status}`,
          type: "ASSESSMENT_APPOINTMENT",
          title: status === "COMPLETED" ? "Avaliação concluída" : "Avaliação cancelada",
          message: `O agendamento de ${appointment.student.user.name} foi ${status === "COMPLETED" ? "concluído" : "cancelado"}.`,
          link: "/assessment-agenda",
        })),
        skipDuplicates: true,
      });

      return updatedAppointment;
    });
  }
}
