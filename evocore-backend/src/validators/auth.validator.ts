import { z } from "zod";

export const registerSchema = z.object({
  name: z.string().min(3, "Nome deve ter pelo menos 3 caracteres").max(100),
  email: z.string().email("E-mail inválido"),
  password: z.string().min(6, "Senha deve ter pelo menos 6 caracteres"),
});

export const registerStudentSchema = z.object({
  name: z.string().trim().min(3, "Informe seu nome completo.").max(120),
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido.")
    .max(254)
    .transform((email) => email.toLowerCase()),
  password: z
    .string()
    .min(8, "A senha deve conter pelo menos 8 caracteres.")
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "A senha deve conter no máximo 72 bytes."
    ),
  gymSlug: z.string().trim().min(1).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i),
  planId: z.string().uuid("Plano inválido.").optional(),
});

export const registerGymOwnerSchema = z.object({
  ownerName: z.string().trim().min(3).max(120),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).refine(
    (password) => Buffer.byteLength(password, "utf8") <= 72,
    "A senha deve conter no máximo 72 bytes."
  ),
  gymName: z.string().trim().min(2).max(120),
});

export const loginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z
    .string()
    .min(6)
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "A senha deve conter no máximo 72 bytes."
    ),
});


export const requestPasswordResetSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Informe um e-mail válido.")
    .max(254)
    .transform((email) => email.toLowerCase()),
});

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i, "Link de redefinição inválido."),
  newPassword: z
    .string()
    .min(8, "A senha deve conter pelo menos 8 caracteres.")
    .refine(
      (password) => Buffer.byteLength(password, "utf8") <= 72,
      "A senha deve conter no máximo 72 bytes."
    ),
});
