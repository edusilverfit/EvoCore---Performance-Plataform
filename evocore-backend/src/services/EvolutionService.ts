import { EvolutionRepository } from "../repositories/EvolutionRepository";
import { AppError } from "../errors/AppError";
import { assertStudentAccess, type AuthenticatedActor } from "../authorization/resource-access";

export class EvolutionService {
  private repository = new EvolutionRepository();

  async getEvolution(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);
    const assessments = await this.repository.getAssessmentsByStudent(studentId, actor.gymId ?? null);

    if (!assessments.length) {
      throw new AppError("Nenhuma avaliação encontrada", 404);
    }

    return {
      weight: assessments.map((item) => ({
        date: item.createdAt,
        value: Number(item.weight),
      })),
      bodyFat: assessments.map((item) => ({
        date: item.createdAt,
        value: Number(item.bodyFatPercentage),
      })),
      muscleMass: assessments.map((item) => ({
        date: item.createdAt,
        value: Number(item.muscleMass),
      })),
      bmi: assessments.map((item) => ({
        date: item.createdAt,
        value: Number(item.bmi),
      })),
    };
  }

  async getSummary(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);
    const assessments = await this.repository.getAssessmentsByStudent(studentId);

    if (assessments.length < 2) {
      throw new AppError("São necessárias pelo menos duas avaliações", 400);
    }

    const first = assessments[0];
    const last = assessments[assessments.length - 1];

    return {
      weightDifference: Number(last.weight || 0) - Number(first.weight || 0),
      bodyFatDifference:
        Number(last.bodyFatPercentage || 0) - Number(first.bodyFatPercentage || 0),
      muscleMassDifference:
        Number(last.muscleMass || 0) - Number(first.muscleMass || 0),
      bmiDifference: Number(last.bmi || 0) - Number(first.bmi || 0),
      assessmentsCount: assessments.length,
    };
  }

  async getFrequency(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);
    const attendances = await this.repository.getAttendancesByStudent(studentId, actor.gymId ?? null);

    return {
      totalAttendances: attendances.length,
      lastCheckIn: attendances.length
        ? attendances[attendances.length - 1].checkInAt
        : null,
    };
  }

  async getDashboard(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);
    const [assessments, attendances] = await Promise.all([
      this.repository.getAssessmentsByStudent(studentId),
      this.repository.getAttendancesByStudent(studentId),
    ]);

    const lastAssessment = assessments[assessments.length - 1];

    return {
      currentWeight: lastAssessment?.weight,
      currentBmi: lastAssessment?.bmi,
      currentBodyFat: lastAssessment?.bodyFatPercentage,
      currentMuscleMass: lastAssessment?.muscleMass,
      attendances: attendances.length,
      lastAssessmentDate: lastAssessment?.createdAt,
    };
  }
}
