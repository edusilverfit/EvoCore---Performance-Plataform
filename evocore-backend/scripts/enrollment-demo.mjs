import assert from "node:assert/strict";
import { createEnrollmentService } from "../src/services/enrollment/create.enrollment.service.ts";
import { generateRecurringPaymentsForEnrollmentService } from "../src/services/payment/recurring-payment.service.ts";
import { payPaymentService } from "../src/services/payment/pay-payment.service.ts";

export async function demonstrateEnrollment(prisma, gym, plan, student) {
  const admin = await prisma.user.create({
    data: { name: "Admin Demo", email: "admin-demo@example.invalid", password: "demo-unused", role: "ADMIN" },
  });
  const enrollment = await createEnrollmentService({ studentId: student.id, planId: plan.id }, gym.id);
  const installments = await prisma.payment.findMany({
    where: { enrollmentId: enrollment.id }, orderBy: { installmentNumber: "asc" },
  });
  assert.equal(installments.length, plan.durationMonths);
  assert.ok(installments.every((item) => Number(item.amount) === Number(plan.price)));
  const recurring = await generateRecurringPaymentsForEnrollmentService(enrollment.id);
  assert.equal(recurring.createdCount, 0);
  const paid = await payPaymentService(installments[0].id, admin.id, gym.id);
  assert.equal(paid.status, "PAID");
  console.log("Matrícula, parcelas e baixa manual simulada validadas no PostgreSQL temporário.");
}
