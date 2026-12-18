CREATE TYPE "PaymentProvider" AS ENUM ('MERCADO_PAGO');

CREATE TABLE "payment_checkout_attempts" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL DEFAULT 'MERCADO_PAGO',
    "idempotencyKey" TEXT NOT NULL,
    "externalOrderId" TEXT,
    "checkoutUrl" TEXT,
    "providerStatus" TEXT,
    "providerStatusDetail" TEXT,
    "providerPaymentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_checkout_attempts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_checkout_attempts_idempotencyKey_key"
ON "payment_checkout_attempts"("idempotencyKey");

CREATE UNIQUE INDEX "payment_checkout_attempts_externalOrderId_key"
ON "payment_checkout_attempts"("externalOrderId");

CREATE INDEX "payment_checkout_attempts_paymentId_createdAt_idx"
ON "payment_checkout_attempts"("paymentId", "createdAt");

ALTER TABLE "payment_checkout_attempts"
ADD CONSTRAINT "payment_checkout_attempts_paymentId_fkey"
FOREIGN KEY ("paymentId") REFERENCES "payments"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "mercadopago_webhook_events" (
    "id" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "action" TEXT,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mercadopago_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "mercadopago_webhook_events_resourceId_createdAt_idx"
ON "mercadopago_webhook_events"("resourceId", "createdAt");
