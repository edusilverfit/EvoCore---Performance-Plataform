import { AppError } from "../errors/AppError";
import { prisma } from "../lib/prisma";

export interface ExerciseLibraryInput {
  name: string;
  muscleGroup: string;
  equipment?: string | null;
  description?: string | null;
  instructions?: string | null;
  imageUrl?: string | null;
  videoUrl?: string | null;
}

const optionalTextFields = ["equipment", "description", "instructions", "imageUrl", "videoUrl"] as const;

function validateText(value: unknown, label: string, maxLength: number) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw new AppError(`${label} é obrigatório e deve ter até ${maxLength} caracteres.`, 400, "VALIDATION_ERROR");
  }
}

export class ExerciseLibraryService {
  async list(search?: string) {
    const term = search?.trim();
    return prisma.exerciseLibraryItem.findMany({
      where: {
        active: true,
        ...(term ? {
          OR: [
            { name: { contains: term, mode: "insensitive" } },
            { muscleGroup: { contains: term, mode: "insensitive" } },
            { equipment: { contains: term, mode: "insensitive" } },
          ],
        } : {}),
      },
      orderBy: [{ muscleGroup: "asc" }, { name: "asc" }],
    });
  }

  async create(data: ExerciseLibraryInput) {
    validateText(data?.name, "Nome", 120);
    validateText(data?.muscleGroup, "Grupo muscular", 80);

    const name = data.name.trim();
    const existing = await prisma.exerciseLibraryItem.findUnique({ where: { name } });
    if (existing) {
      throw new AppError("Já existe um exercício com esse nome.", 409, "EXERCISE_ALREADY_EXISTS");
    }

    const safeData: ExerciseLibraryInput = {
      name,
      muscleGroup: data.muscleGroup.trim(),
    };
    for (const field of optionalTextFields) {
      const value = data[field];
      if (value !== undefined && value !== null) {
        if (typeof value !== "string" || value.length > (field === "description" || field === "instructions" ? 2000 : 500)) {
          throw new AppError("Um dos campos complementares excede o limite permitido.", 400, "INVALID_EXERCISE_DETAILS");
        }
        Object.assign(safeData, { [field]: value.trim() || null });
      }
    }

    return prisma.exerciseLibraryItem.create({ data: safeData });
  }

  async update(id: string, data: Partial<ExerciseLibraryInput>) {
    const current = await prisma.exerciseLibraryItem.findUnique({ where: { id } });
    if (!current || !current.active) {
      throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    }

    const safeData: Partial<ExerciseLibraryInput> = {};
    if (data.name !== undefined) {
      validateText(data.name, "Nome", 120);
      safeData.name = data.name.trim();
    }
    if (data.muscleGroup !== undefined) {
      validateText(data.muscleGroup, "Grupo muscular", 80);
      safeData.muscleGroup = data.muscleGroup.trim();
    }
    for (const field of optionalTextFields) {
      const value = data[field];
      if (value !== undefined) {
        if (value !== null && (typeof value !== "string" || value.length > (field === "description" || field === "instructions" ? 2000 : 500))) {
          throw new AppError("Um dos campos complementares excede o limite permitido.", 400, "INVALID_EXERCISE_DETAILS");
        }
        Object.assign(safeData, { [field]: typeof value === "string" ? value.trim() || null : value });
      }
    }
    if (Object.keys(safeData).length === 0) {
      throw new AppError("Informe ao menos um campo para atualizar.", 400, "EMPTY_UPDATE");
    }

    return prisma.exerciseLibraryItem.update({ where: { id }, data: safeData });
  }

  async deactivate(id: string) {
    const current = await prisma.exerciseLibraryItem.findUnique({ where: { id } });
    if (!current || !current.active) {
      throw new AppError("Exercício não encontrado.", 404, "EXERCISE_NOT_FOUND");
    }
    return prisma.exerciseLibraryItem.update({ where: { id }, data: { active: false } });
  }
}
