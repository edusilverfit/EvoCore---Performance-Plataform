import { z } from "zod";

const paymentMethodSchema = z.enum(["CREDIT_CARD", "DEBIT_CARD", "PIX"]);

export const createEnrollmentSchema =
  z.object({
    studentId: z.string().uuid(),

    planId: z.string().uuid(),
    paymentMethod: paymentMethodSchema.optional(),
  });

export const createStudentEnrollmentSchema = z.object({
  planId: z.string().uuid(),
  paymentMethod: paymentMethodSchema.optional(),
});
