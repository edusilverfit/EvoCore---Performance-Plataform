import { z } from "zod";

export const createInstructorSchema = z.object({
  name: z.string().min(3),

  email: z.string().email(),

  password: z.string().min(6),

  specialty: z.string().min(2)
});

export const updateInstructorSchema = z.object({
  specialty: z.string().optional()
});