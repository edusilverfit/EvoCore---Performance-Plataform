import { createHmac, timingSafeEqual } from "node:crypto";

const MAX_SIGNATURE_AGE_MS = 5 * 60 * 1000;

export function validateMercadoPagoWebhookSignature(input: {
  signature: unknown;
  requestId: unknown;
  dataId: unknown;
  secret: string;
  now?: number;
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

  // Mercado Pago has emitted timestamps in both seconds and milliseconds.
  const rawTimestamp = Number(timestamp);
  if (!Number.isSafeInteger(rawTimestamp)) return false;
  const timestampMs = timestamp.length >= 13
    ? rawTimestamp
    : rawTimestamp * 1000;

  if (
    !Number.isSafeInteger(timestampMs) ||
    Math.abs((input.now ?? Date.now()) - timestampMs) > MAX_SIGNATURE_AGE_MS
  ) {
    return false;
  }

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
