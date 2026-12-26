import { z } from "zod";

export const instructorRegistrationRequestSchema = z.object({
  name: z.string().trim().min(3, "Nome deve ter pelo menos 3 caracteres").max(120, "Nome deve ter no máximo 120 caracteres"),

  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "E-mail deve ter no máximo 254 caracteres")
    .email("E-mail inválido"),

  specialty: z.string().trim().min(2, "Informe uma especialidade").max(120, "Especialidade deve ter no máximo 120 caracteres"),
  gymSlug: z.string().trim().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i),
});
