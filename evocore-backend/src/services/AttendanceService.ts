import { createHash } from "node:crypto";

import { AttendanceRepository } from "../repositories/AttendanceRepository";
import { StudentRepository } from "../repositories/StudentRepository";
import { AppError } from "../errors/AppError";

type StudentWithAccess = NonNullable<
  Awaited<ReturnType<StudentRepository["findById"]>>
>;

export class AttendanceService {
  private repository = new AttendanceRepository();

  private students = new StudentRepository();

  // Valida as condições de acesso do aluno
  private validateStudentAccess(student: StudentWithAccess) {
    if (!student.active || !student.user.active) {
      throw new AppError(
        "Acesso bloqueado. Aluno inativo.",
        403
      );
    }

    const now = new Date();

    const activeEnrollment = student.enrollments.some(
      (enrollment) =>
        enrollment.status === "ACTIVE" &&
        enrollment.startDate <= now &&
        enrollment.endDate >= now
    );

    if (!activeEnrollment) {
      throw new AppError(
        "Acesso bloqueado. Aluno sem matrícula vigente.",
        403
      );
    }

    if (student.payments.length > 0) {
      throw new AppError(
        "Acesso bloqueado. Existem mensalidades pendentes ou atrasadas.",
        403
      );
    }
  }

  // Registra a entrada e impede duplicidade
  private async registerCheckIn(studentId: string) {
    const attendanceToday =
      await this.repository.findTodayAttendance(studentId);

    if (attendanceToday) {
      throw new AppError(
        "Aluno já realizou check-in hoje.",
        409
      );
    }

    return this.repository.create(studentId);
  }

  // Check-in manual
  async checkIn(studentId: string) {
    const student = await this.students.findById(studentId);

    if (!student) {
      throw new AppError("Aluno não encontrado.", 404);
    }

    this.validateStudentAccess(student);

    return this.registerCheckIn(studentId);
  }

  // Check-in por QR Code
  async checkInWithQrCode(token: string) {
    if (!token || typeof token !== "string" || !token.trim()) {
      throw new AppError("QR Code inválido.", 400);
    }

    const tokenHash = createHash("sha256")
      .update(token.trim())
      .digest("hex");

    const student =
      await this.students.findByQrCodeTokenHash(tokenHash);

    if (!student) {
      throw new AppError(
        "QR Code inválido ou não encontrado.",
        404
      );
    }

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

  async getHistory(studentId: string) {
    return this.repository.findByStudent(studentId);
  }

  async getTodayAttendances() {
    return this.repository.findToday();
  }

  async getTodayCount() {
    return this.repository.countToday();
  }

  async getLastSevenDays() {
  return this.repository.getLastSevenDays();
}
}