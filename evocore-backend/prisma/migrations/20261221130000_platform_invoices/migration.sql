CREATE TYPE "PlatformInvoiceStatus" AS ENUM ('PENDING', 'PAID', 'CANCELLED');
CREATE TABLE "platform_invoices" (
  "id" TEXT NOT NULL,
  "gymId" TEXT NOT NULL,
  "period" TEXT NOT NULL,
  "amount" DECIMAL(10,2) NOT NULL,
  "dueDate" TIMESTAMP(3) NOT NULL,
  "status" "PlatformInvoiceStatus" NOT NULL DEFAULT 'PENDING',
  "paymentMethod" "EnrollmentPaymentMethod",
  "pixKey" TEXT,
  "creditUrl" TEXT,
  "debitUrl" TEXT,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "platform_invoices_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_invoices_gymId_fkey" FOREIGN KEY ("gymId") REFERENCES "Gym"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "platform_invoices_gymId_period_key" ON "platform_invoices"("gymId", "period");
CREATE INDEX "platform_invoices_gymId_dueDate_idx" ON "platform_invoices"("gymId", "dueDate");
