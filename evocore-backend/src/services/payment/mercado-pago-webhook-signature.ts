import { createHmac, timingSafeEqual } from "node:crypto";

export function validateMercadoPagoWebhookSignature(input: {
  signature: unknown;
  requestId: unknown;
  dataId: unknown;
  secret: string;
}): boolean {
  const signature = typeof input.signature === "string"
    ? input.signature
    : "";
  const requestId = typeof input.requestId === "string"
    ? input.requestId
    : "";
  const dataId = typeof input.dataId === "string"
    ? input.dataId.toLowerCase()
    : "";

  if (!signature || !requestId || !dataId || !input.secret) {
    return false;
  }

  const parts = new Map<string, string>();
  for (const part of signature.split(",")) {
    const separator = part.indexOf("=");
    if (separator <= 0) continue;
    parts.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim());
  }

  const timestamp = parts.get("ts");
  const signatures = signature
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1="))
    .map((part) => part.slice(3));

  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
    return false;
  }

  // Validate timestamp syntax, but do not impose a freshness window:
  // Mercado Pago retries undelivered webhooks after increasing intervals.
  // HMAC validation plus persistent event idempotency handles replay safely.
  const rawTimestamp = Number(timestamp);
  if (!Number.isSafeInteger(rawTimestamp) || rawTimestamp <= 0) return false;

  const manifest = `id:${dataId};request-id:${requestId};ts:${timestamp};`;
  const expected = createHmac("sha256", input.secret)
    .update(manifest)
    .digest();

  return signatures.some((candidate) => {
    if (!/^[a-f0-9]{64}$/i.test(candidate)) return false;

    const provided = Buffer.from(candidate, "hex");
    return (
      provided.length === expected.length &&
      timingSafeEqual(provided, expected)
    );
  });
}
