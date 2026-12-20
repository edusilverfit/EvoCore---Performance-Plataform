import { prisma } from "../lib/prisma";
import { AssessmentRepository } from "../repositories/AssessmentRepository";
import { AppError } from "../errors/AppError";
import {
  assertAssessmentAccess,
  assertStudentAccess,
  getInstructorId,
  type AuthenticatedActor,
} from "../authorization/resource-access";

export class AssessmentService {
  private repository = new AssessmentRepository();

  async create(data: any, actor: AuthenticatedActor) {
    if (!data || typeof data !== "object" || Array.isArray(data) || !data.studentId) {
      throw new AppError("studentId é obrigatório.", 400, "VALIDATION_ERROR");
    }

    const validatePositive = (value: unknown, field: string) => {
      if (value !== undefined && value !== null &&
          (typeof value !== "number" || !Number.isFinite(value) || value <= 0)) {
        const messages: Record<string, string> = {
          Peso: "Peso inválido",
          Altura: "Altura inválida",
          "Massa muscular": "Massa muscular inválida",
        };
        throw new AppError(messages[field] ?? "Medida inválida.", 400, "INVALID_ASSESSMENT_VALUE");
      }
    };
    validatePositive(data.weight, "Peso");
    validatePositive(data.height, "Altura");
    validatePositive(data.muscleMass, "Massa muscular");

    if (data.bodyFatPercentage !== undefined && data.bodyFatPercentage !== null &&
        (typeof data.bodyFatPercentage !== "number" || !Number.isFinite(data.bodyFatPercentage) ||
         data.bodyFatPercentage < 0 || data.bodyFatPercentage > 100)) {
      throw new AppError("Percentual de gordura inválido.", 400, "INVALID_BODY_FAT_PERCENTAGE");
    }
    if (data.observations !== undefined &&
        (typeof data.observations !== "string" || data.observations.length > 2000)) {
      throw new AppError("As observações devem ter até 2000 caracteres.", 400, "INVALID_ASSESSMENT_OBSERVATIONS");
    }

    let instructorId: string;
    if (actor.role === "INSTRUCTOR") {
      instructorId = await getInstructorId(actor.id, actor.gymId ?? null);
      await assertStudentAccess(actor, data.studentId);
    } else if (actor.role === "ADMIN") {
      if (typeof data.instructorId !== "string" || !data.instructorId) {
        throw new AppError("Instrutor obrigatório.", 400, "VALIDATION_ERROR");
      }
      instructorId = data.instructorId;
    } else {
      throw new AppError("Acesso negado.", 403, "ACCESS_DENIED");
    }

    const student = await prisma.student.findFirst({
      where: { id: data.studentId, gymId: actor.gymId ?? null },
      select: { id: true, active: true, user: { select: { active: true } } },
    });

    if (!student || !student.active || !student.user.active) {
      throw new AppError("Aluno não encontrado ou inativo.", 404, "STUDENT_NOT_FOUND");
    }

    const instructor = await prisma.instructor.findFirst({
      where: { id: instructorId, gymId: actor.gymId ?? null },
      select: { id: true, user: { select: { active: true } } },
    });

    if (!instructor || !instructor.user.active) {
      throw new AppError("Instrutor não encontrado ou inativo.", 404, "INSTRUCTOR_NOT_FOUND");
    }

    const weight = data.weight ?? null;
    const height = data.height ?? null;
    const bmi = weight !== null && height !== null
      ? Number((weight / (height * height)).toFixed(2))
      : null;

    // Explicit whitelist: never forward client-controlled IDs, timestamps, ownership,
    // calculated fields, or arbitrary Prisma properties to the persistence layer.
    return this.repository.create({
      studentId: data.studentId,
      instructorId,
      ...(weight !== null ? { weight } : {}),
      ...(height !== null ? { height } : {}),
      ...(data.bodyFatPercentage !== undefined ? { bodyFatPercentage: data.bodyFatPercentage } : {}),
      ...(data.muscleMass !== undefined ? { muscleMass: data.muscleMass } : {}),
      ...(data.observations !== undefined ? { observations: data.observations.trim() } : {}),
      bmi,
    });
  }

  async findById(id: string, actor: AuthenticatedActor) {
    await assertAssessmentAccess(actor, id);
    return this.repository.findById(id, actor.gymId ?? null);
  }

  async findByStudent(studentId: string, actor: AuthenticatedActor) {
    await assertStudentAccess(actor, studentId);
    return this.repository.findByStudent(studentId, actor.gymId ?? null);
  }

  async delete(id: string, actor: AuthenticatedActor) {
    await assertAssessmentAccess(actor, id);
    return this.repository.delete(id, actor.gymId ?? null);
  }
}
