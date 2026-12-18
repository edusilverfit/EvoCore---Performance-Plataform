import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { validateMercadoPagoWebhookSignature } from "./mercado-pago-webhook-signature";

const secret = "test-webhook-secret";

function signedHeader(dataId: string, requestId: string, timestamp: string) {
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${timestamp};`;
  const v1 = createHmac("sha256", secret).update(manifest).digest("hex");
  return `ts=${timestamp},v1=${v1}`;
}

describe("validateMercadoPagoWebhookSignature", () => {
  it("accepts a valid signature with a millisecond timestamp", () => {
    const now = Date.now();
    const timestamp = String(now);

    expect(
      validateMercadoPagoWebhookSignature({
        signature: signedHeader("ORDER-123", "request-123", timestamp),
        requestId: "request-123",
        dataId: "order-123",
        secret,
      })
    ).toBe(true);
  });

  it("accepts the seconds timestamp format", () => {
    const now = Date.now();
    const timestamp = String(Math.floor(now / 1000));

    expect(
      validateMercadoPagoWebhookSignature({
        signature: signedHeader("order-123", "request-123", timestamp),
        requestId: "request-123",
        dataId: "order-123",
        secret,
      })
    ).toBe(true);
  });

  it("rejects tampered resource IDs and request IDs", () => {
    const now = Date.now();
    const timestamp = String(now);
    const signature = signedHeader("order-123", "request-123", timestamp);

    expect(
      validateMercadoPagoWebhookSignature({
        signature,
        requestId: "different-request",
        dataId: "order-123",
        secret,
        now,
      })
    ).toBe(false);

    expect(
      validateMercadoPagoWebhookSignature({
        signature,
        requestId: "request-123",
        dataId: "different-order",
        secret,
        now,
      })
    ).toBe(false);
  });

  it("accepts legitimately signed delayed retries and rejects malformed hashes or missing fields", () => {
    const staleTimestamp = String(Date.now() - 24 * 60 * 60 * 1000);

    expect(
      validateMercadoPagoWebhookSignature({
        signature: signedHeader("order-123", "request-123", staleTimestamp),
        requestId: "request-123",
        dataId: "order-123",
        secret,
      })
    ).toBe(true);

    expect(
      validateMercadoPagoWebhookSignature({
        signature: `ts=${Date.now()},v1=not-a-valid-hash`,
        requestId: "request-123",
        dataId: "order-123",
        secret,
      })
    ).toBe(false);

    expect(
      validateMercadoPagoWebhookSignature({
        signature: "",
        requestId: "request-123",
        dataId: "order-123",
        secret,
      })
    ).toBe(false);
  });
});
