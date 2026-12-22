CREATE TYPE "EnrollmentPaymentMethod" AS ENUM ('CREDIT_CARD', 'DEBIT_CARD', 'PIX');
ALTER TABLE "enrollments" ADD COLUMN "paymentMethod" "EnrollmentPaymentMethod";
