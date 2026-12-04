import { AttendanceRepository } from "../repositories/AttendanceRepository";
import { StudentRepository } from "../repositories/StudentRepository";
import { AppError } from "../errors/AppError";

export class AttendanceService {

  private repository =
    new AttendanceRepository();

  private students =
    new StudentRepository();

  async checkIn(studentId: string) {
    const student =
      await this.students.findById(studentId);

    if (!student) {
      throw new AppError("Aluno não encontrado.", 404);
    }

    const attendanceToday =
      await this.repository.findTodayAttendance(studentId);

    if (attendanceToday) {
      throw new AppError(
        "Aluno já realizou check-in hoje.",
        409
      );
    }

    return this.repository.create(
      studentId
    );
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
}