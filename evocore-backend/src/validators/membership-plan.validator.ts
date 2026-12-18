import { z } from "zod";

export const createMembershipPlanSchema = z.object({
  name: z.string().trim().min(3).max(80),
  price: z.number().positive(),
  durationMonths: z.number().int().positive(),
});

export const updateMembershipPlanSchema = z.object({
  name: z.string().trim().min(3).max(80).optional(),
  price: z.number().positive().optional(),
  durationMonths: z.number().int().positive().optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "Informe ao menos um campo para atualizar.",
});

export const updateMembershipPlanStatusSchema = z.object({
  active: z.boolean(),
});
