import { z } from "zod";

export const acceptInstructorInvitationSchema = z.object({
  token: z.string().min(1, "Token do convite obrigatório"),

  password: z
    .string()
    .min(8, "A senha deve ter pelo menos 8 caracteres")
    .max(72, "A senha deve ter no máximo 72 caracteres"),
});