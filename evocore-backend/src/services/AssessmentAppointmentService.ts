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
  async list(from?: string, to?: string, gymId: string | null = null) {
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
      where: { ...where, student: { is: { gymId } }, instructor: { is: { gymId } } },
      include: appointmentInclude,
      orderBy: { scheduledAt: "asc" },
    });
  }

  async create(input: CreateAppointmentInput, creatorUserId: string, gymId: string | null = null) {
    const scheduledAt = new Date(input.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      throw new AppError("Escolha uma data futura para a avaliação.", 400);
    }
    if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 15 || input.durationMinutes > 240) {
      throw new AppError("A duração deve estar entre 15 e 240 minutos.", 400, "INVALID_APPOINTMENT_DURATION");
    }

    const [student, instructor] = await Promise.all([
      prisma.student.findFirst({
        where: { id: input.studentId, gymId },
        include: { user: { select: { id: true, name: true, active: true } } },
      }),
      prisma.instructor.findFirst({
        where: { id: input.instructorId, gymId },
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
    const scheduledEnd = new Date(scheduledAt.getTime() + input.durationMinutes * 60_000);

    return prisma.$transaction(async (transaction) => {
      // Serialize booking attempts for both resources. Acquire locks in a stable
      // order so two requests involving the same student/instructor cannot race
      // past the overlap check or deadlock each other.
      const lockKeys = [
        `assessment-appointment:student:${input.studentId}`,
        `assessment-appointment:instructor:${input.instructorId}`,
      ].sort();
      for (const lockKey of lockKeys) {
        await transaction.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
      }

      // A candidate can overlap only if it starts within the previous maximum
      // duration (240 minutes) and before this appointment ends.
      const candidates = await transaction.assessmentAppointment.findMany({
        where: {
          status: "SCHEDULED",
          scheduledAt: {
            gte: new Date(scheduledAt.getTime() - 240 * 60_000),
            lt: scheduledEnd,
          },
          OR: [
            { studentId: input.studentId },
            { instructorId: input.instructorId },
          ],
        },
        select: { id: true, studentId: true, instructorId: true, scheduledAt: true, durationMinutes: true },
      });
      const conflict = candidates.some((candidate) => {
        if (candidate.studentId !== input.studentId && candidate.instructorId !== input.instructorId) return false;
        const existingEnd = new Date(candidate.scheduledAt.getTime() + candidate.durationMinutes * 60_000);
        return candidate.scheduledAt < scheduledEnd && existingEnd > scheduledAt;
      });
      if (conflict) {
        throw new AppError(
          "O aluno ou instrutor já possui um agendamento nesse intervalo.",
          409,
          "APPOINTMENT_TIME_CONFLICT"
        );
      }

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
    actorUserId: string,
    gymId: string | null = null
  ) {
    const appointment = await prisma.assessmentAppointment.findFirst({
      where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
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
      where: { role: "ADMIN", active: true, ...(gymId ? { gyms: { some: { id: gymId } } } : {}) },
      select: { id: true },
    });
    const recipients = new Set([
      actorUserId,
      appointment.student.user.id,
      appointment.instructor.user.id,
      ...admins.map((user) => user.id),
    ]);

    return prisma.$transaction(async (transaction) => {
      const updatedAppointment = await transaction.assessmentAppointment.updateMany({
        where: { id, student: { is: { gymId } }, instructor: { is: { gymId } }, status: "SCHEDULED" },
        data: { status },
      });
      if (updatedAppointment.count !== 1) {
        throw new AppError("Este agendamento já foi alterado.", 409);
      }
      const refreshedAppointment = await transaction.assessmentAppointment.findFirst({
        where: { id, student: { is: { gymId } }, instructor: { is: { gymId } } },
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

      return refreshedAppointment;
    });
  }
}
