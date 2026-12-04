import { z } from "zod";

export const createStudentSchema = z.object({
  name: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(6),
  phone: z.string().optional(),
  birthDate: z.string().optional(),
  address: z.string().optional(),
});

export const updateStudentSchema = z.object({
  phone: z.string().optional(),
  address: z.string().optional(),
  active: z.boolean().optional(),
});
