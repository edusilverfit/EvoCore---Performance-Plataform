import { z } from "zod";

export const instructorRegistrationRequestSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter pelo menos 3 caracteres"),

  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("E-mail inválido"),

  specialty: z
    .string()
    .trim()
    .min(2, "Informe uma especialidade"),

  gymSlug: z.string().trim().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i),
});