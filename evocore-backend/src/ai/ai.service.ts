import { z } from "zod";
import { AppError } from "../errors/AppError";
import {
  getMonthlyRevenue,
  monthlyRevenueInputSchema,
} from "./tools/financial.tool";
import { getStudentEvolution } from "./tools/evolution.tool";
import {
  listDelinquentStudents,
  listInactiveStudents,
  searchStudent,
} from "./tools/student.tool";

const searchStudentInputSchema = z
  .object({
    query: z.string().trim().min(2).max(100),
    limit: z.number().int().min(1).max(20).optional(),
  })
  .strict();

const noInputSchema = z.object({}).strict();
const evolutionInputSchema = z
  .object({ studentId: z.string().uuid() })
  .strict();

export const aiToolPermissions = {
  searchStudent: ["ADMIN", "INSTRUCTOR"],
  listDelinquentStudents: ["ADMIN"],
  listInactiveStudents: ["ADMIN"],
  getMonthlyRevenue: ["ADMIN"],
  getStudentEvolution: ["ADMIN", "INSTRUCTOR"],
} as const;

const toolDefinitions = {
  searchStudent: {
    description: "Busca alunos por nome ou e-mail.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", minLength: 2, maxLength: 100 },
        limit: { type: "integer", minimum: 1, maximum: 20 },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  listDelinquentStudents: {
    description: "Lista alunos com pagamentos vencidos pendentes.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  listInactiveStudents: {
    description: "Lista alunos desativados.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
  },
  getMonthlyRevenue: {
    description: "Calcula a receita recebida em um mês.",
    inputSchema: {
      type: "object",
      properties: {
        month: { type: "integer", minimum: 1, maximum: 12 },
        year: { type: "integer", minimum: 2000, maximum: 2100 },
      },
      additionalProperties: false,
    },
  },
  getStudentEvolution: {
    description: "Resume a evolução física de um aluno.",
    inputSchema: {
      type: "object",
      properties: {
        studentId: { type: "string", format: "uuid" },
      },
      required: ["studentId"],
      additionalProperties: false,
    },
  },
} as const;

type AiRole = "ADMIN" | "INSTRUCTOR";
type AiToolName = keyof typeof aiToolPermissions;

function isAiRole(role: string): role is AiRole {
  return role === "ADMIN" || role === "INSTRUCTOR";
}

function isAiToolName(name: string): name is AiToolName {
  return Object.prototype.hasOwnProperty.call(aiToolPermissions, name);
}

export class AiService {
  getAvailableTools(role: string) {
    if (!isAiRole(role)) return [];

    return (Object.keys(toolDefinitions) as AiToolName[])
      .filter((name) =>
        aiToolPermissions[name].some((allowedRole) => allowedRole === role)
      )
      .map((name) => ({
        name,
        ...toolDefinitions[name],
      }));
  }

  async executeTool(name: string, input: unknown, role: string) {
    if (!isAiToolName(name)) {
      throw new AppError("Ferramenta de IA não encontrada.", 404, "AI_TOOL_NOT_FOUND");
    }

    if (
      !isAiRole(role) ||
      !aiToolPermissions[name].some((allowedRole) => allowedRole === role)
    ) {
      throw new AppError("Acesso negado à ferramenta de IA.", 403, "ACCESS_DENIED");
    }

    switch (name) {
      case "searchStudent": {
        const parsed = searchStudentInputSchema.parse(input ?? {});
        return searchStudent(parsed.query, role, parsed.limit);
      }
      case "listDelinquentStudents":
        noInputSchema.parse(input ?? {});
        return listDelinquentStudents();
      case "listInactiveStudents":
        noInputSchema.parse(input ?? {});
        return listInactiveStudents();
      case "getMonthlyRevenue": {
        const parsed = monthlyRevenueInputSchema.parse(input ?? {});
        return getMonthlyRevenue(parsed);
      }
      case "getStudentEvolution": {
        const parsed = evolutionInputSchema.parse(input ?? {});
        return getStudentEvolution(parsed.studentId);
      }
    }
  }
}
