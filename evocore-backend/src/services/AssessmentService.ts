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
    if (!data.studentId) {
      throw new AppError("studentId é obrigatório.", 400, "VALIDATION_ERROR");
    }

    if (data.weight != null && Number(data.weight) <= 0) {
      throw new AppError("Peso inválido.", 400, "INVALID_ASSESSMENT_WEIGHT");
    }

    if (data.height != null && Number(data.height) <= 0) {
      throw new AppError("Altura inválida.", 400, "INVALID_ASSESSMENT_HEIGHT");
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

    let bmi = null;
    if (data.weight && data.height) {
      bmi = Number(data.weight) / (Number(data.height) * Number(data.height));
    }

    const { instructorId: _requestedInstructorId, ...safeData } = data;
    return this.repository.create({
      ...safeData,
      instructorId,
      bmi: bmi ? Number(bmi.toFixed(2)) : null,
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
