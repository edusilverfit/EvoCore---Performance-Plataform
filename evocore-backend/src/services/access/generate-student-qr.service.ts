import { randomBytes, createHash } from "node:crypto";
import QRCode from "qrcode";

export async function generateStudentQrCode() {
  // Gera um token aleatório e seguro
  const token = randomBytes(32).toString("hex");

  // Gera o hash SHA-256
  const tokenHash = createHash("sha256")
    .update(token)
    .digest("hex");

  // Gera a imagem do QR Code
  const qrCode = await QRCode.toDataURL(token, {
    errorCorrectionLevel: "H",
    margin: 2,
    width: 320,
  });

  return {
    token,
    tokenHash,
    qrCode,
  };
}