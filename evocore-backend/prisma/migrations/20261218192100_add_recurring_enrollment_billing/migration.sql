ALTER TABLE "enrollments"
ADD COLUMN "billingAmount" DECIMAL(10, 2),
ADD COLUMN "billingInstallments" INTEGER;

UPDATE "enrollments" AS enrollment
SET
  "billingAmount" = plan."price",
  "billingInstallments" = plan."durationMonths"
FROM "membership_plans" AS plan
WHERE enrollment."planId" = plan."id";

ALTER TABLE "enrollments"
ALTER COLUMN "billingAmount" SET NOT NULL,
ALTER COLUMN "billingInstallments" SET NOT NULL;

ALTER TABLE "payments"
ADD COLUMN "installmentNumber" INTEGER;

CREATE UNIQUE INDEX "payments_enrollmentId_installmentNumber_key"
ON "payments"("enrollmentId", "installmentNumber");
