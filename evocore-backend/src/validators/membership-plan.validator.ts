import { z } from "zod";

export const createMembershipPlanSchema =
  z.object({
    name: z.string().min(3),

    price: z.number().positive(),

    durationMonths: z
      .number()
      .int()
      .positive(),
  });

export const updateMembershipPlanSchema =
  z.object({
    name: z.string().min(3).optional(),

    price: z.number().positive().optional(),

    durationMonths: z
      .number()
      .int()
      .positive()
      .optional(),
  });