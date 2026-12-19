import { z } from "zod";

export const createEnrollmentSchema =
  z.object({
    studentId: z.string().uuid(),

    planId: z.string().uuid(),
  });

export const createStudentEnrollmentSchema = z.object({
  planId: z.string().uuid(),
});
