import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).optional();

export const updateGymProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: optionalText(1000), phone: optionalText(30),
  email: z.union([z.string().trim().email().max(254), z.literal("")]).optional(),
  website: z.union([z.string().trim().url().max(255), z.literal("")]).optional(),
  address: optionalText(180), city: optionalText(100), state: optionalText(80),
  postalCode: optionalText(20), instagram: optionalText(120),
  timezone: z.string().trim().min(1).max(100).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: "Informe ao menos um campo para atualizar.",
});
