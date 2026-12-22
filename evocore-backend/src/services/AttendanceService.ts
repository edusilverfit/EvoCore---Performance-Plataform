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

  private requireGymId(actor: AuthenticatedActor): string {
    if (!actor.gymId) {
      throw new AppError("Academia não identificada.", 403, "GYM_NOT_ASSOCIATED");
    }
    return actor.gymId;
  }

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

  private getInstructorScope(actor: AuthenticatedActor): string | undefined {
    if (actor.role === "ADMIN") return undefined;
    if (actor.role === "INSTRUCTOR") return actor.id;
    throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
  }

  async checkIn(studentId: string, actor: AuthenticatedActor) {
    const gymId = this.requireGymId(actor);
    await assertStudentAccess(actor, studentId);

    const student = await this.students.findById(studentId, gymId);
    if (!student) {
      throw new AppError("Aluno não encontrado.", 404);
    }

    this.validateStudentAccess(student);
    return this.repository.create(studentId, gymId);
  }

  async checkInWithQrCode(token: string, actor: AuthenticatedActor) {
    if (!token || typeof token !== "string" || !token.trim()) {
      throw new AppError("QR Code inválido.", 400);
    }

    const gymId = this.requireGymId(actor);
    const tokenHash = createHash("sha256")
      .update(token.trim())
      .digest("hex");

    const student = await this.students.findByQrCodeTokenHash(tokenHash, gymId);

    if (!student) {
      throw new AppError("QR Code inválido ou não encontrado.", 404);
    }

    await assertStudentAccess(actor, student.id);
    this.validateStudentAccess(student);

    const attendance = await this.repository.create(student.id, gymId);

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
    const gymId = this.requireGymId(actor);
    await assertStudentAccess(actor, studentId);
    return this.repository.findByStudent(studentId, gymId);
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
