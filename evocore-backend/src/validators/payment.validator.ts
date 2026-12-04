import { z } from "zod";

export const createPaymentSchema = z.object({
  studentId: z.string().uuid(),

  enrollmentId: z.string().uuid().optional(),

  amount: z.number().positive(),

  dueDate: z.string(),
});