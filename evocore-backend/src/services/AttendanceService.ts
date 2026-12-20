import { createHash } from "node:crypto";

import { AttendanceRepository } from "../repositories/AttendanceRepository";
import { StudentRepository } from "../repositories/StudentRepository";
import { AppError } from "../errors/AppError";
import {
  assertStudentAccess,
  type AuthenticatedActor,
} from "../authorization/resource-access";

type StudentWithAccess = NonNullable<
  Awaited<ReturnType<StudentRepository["findById"]>>
>;

export class AttendanceService {
  private repository = new AttendanceRepository();
  private students = new StudentRepository();

  private validateStudentAccess(student: StudentWithAccess) {
    if (!student.active || !student.user.active) {
      throw new AppError("Acesso bloqueado. Aluno inativo.", 403);
    }

    const now = new Date();
    const activeEnrollment = student.enrollments.some(
      (enrollment) =>
        enrollment.status === "ACTIVE" &&
        enrollment.startDate <= now &&
        enrollment.endDate >= now
    );

    if (!activeEnrollment) {
      throw new AppError("Acesso bloqueado. Aluno sem matrícula vigente.", 403);
    }

    if (student.payments.length > 0) {
      throw new AppError(
        "Acesso bloqueado. Existem mensalidades pendentes ou atrasadas.",
        403
      );
    }
  }

  private async registerCheckIn(studentId: string) {
    const attendanceToday = await this.repository.findTodayAttendance(studentId);

    if (attendanceToday) {
      throw new AppError("Aluno já realizou check-in hoje.", 409);
    }

    return this.repository.create(studentId);
  }

  private getInstructorScope(actor: AuthenticatedActor): string | undefined {
    if (actor.role === "ADMIN") return undefined;
    if (actor.role === "INSTRUCTOR") return actor.id;
    throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
  }

  async checkIn(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);

    const student = await this.students.findById(studentId);
    if (!student) {
      throw new AppError("Aluno não encontrado.", 404);
    }

    this.validateStudentAccess(student);
    return this.registerCheckIn(studentId);
  }

  async checkInWithQrCode(token: string, actor: AuthenticatedActor) {
    if (!token || typeof token !== "string" || !token.trim()) {
      throw new AppError("QR Code inválido.", 400);
    }

    const tokenHash = createHash("sha256")
      .update(token.trim())
      .digest("hex");

    const student = await this.students.findByQrCodeTokenHash(tokenHash);

    if (!student) {
      throw new AppError("QR Code inválido ou não encontrado.", 404);
    }

    await assertStudentAccess(actor, student.id);
    this.validateStudentAccess(student);

    const attendance = await this.registerCheckIn(student.id);

    return {
      attendance,
      student: {
        id: student.id,
        name: student.user.name,
        email: student.user.email,
      },
    };
  }

  async getHistory(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);
    return this.repository.findByStudent(studentId);
  }

  async getTodayAttendances(actor: AuthenticatedActor) {
    return this.repository.findToday(this.getInstructorScope(actor), actor.gymId ?? null);
  }

  async getTodayCount(actor: AuthenticatedActor) {
    return this.repository.countToday(this.getInstructorScope(actor), actor.gymId ?? null);
  }

  async getLastSevenDays(actor: AuthenticatedActor) {
    return this.repository.getLastSevenDays(this.getInstructorScope(actor), actor.gymId ?? null);
  }
}
