import { prisma } from "../lib/prisma";
import { AssessmentRepository } from "../repositories/AssessmentRepository";
import { AppError }
from "../errors/AppError";

export class AssessmentService {

  private repository =
    new AssessmentRepository();

  async create(data: any) {
    if (!data.studentId) {
      throw new Error("studentId é obrigatório");
    }

    if (!data.instructorId) {
      throw new Error("instructorId é obrigatório");
    }

    if (data.weight != null && Number(data.weight) <= 0) {
      throw new Error("Peso inválido");
    }

    if (data.height != null && Number(data.height) <= 0) {
      throw new Error("Altura inválida");
    }

    const student =
      await prisma.student.findUnique({
        where: {
          id: data.studentId
        }
      });

    if (!student) {
      throw new AppError(
      "Aluno não encontrado",
         404
    );
  }

    const instructor =
      await prisma.instructor.findUnique({
        where: {
          id: data.instructorId
        }
      });

    if (!instructor) {
      throw new AppError(
        "Instrutor não encontrado",
       404
    );
  }

    let bmi = null;

    if (data.weight && data.height) {

      bmi =
        Number(data.weight) /
        (
          Number(data.height) *
          Number(data.height)
        );
    }

    return this.repository.create({
      ...data,
      bmi: bmi
        ? Number(bmi.toFixed(2))
        : null
    });
  }

  async findById(id: string) {
    return this.repository.findById(id);
  }

  async findByStudent(studentId: string) {
    return this.repository.findByStudent(
      studentId
    );
  }

  async delete(id: string) {
    return this.repository.delete(id);
  }
}