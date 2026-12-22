import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createInvoicePixQr } from "../src/services/platform/pix-invoice-qr";

async function main() {
  const { PLATFORM_PIX_KEY: key, PLATFORM_PIX_NAME: name, PLATFORM_PIX_CITY: city, PLATFORM_MONTHLY_PRICE: price } = process.env;
  if (!key || !name || !city || !price) throw new Error("Configure os dados Pix e o valor mensal.");
  const { image } = await createInvoicePixQr({
    key, name, city, amount: Number(price), invoiceId: "EVOCORE350",
  });
  const directory = resolve(".local");
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, "pix-evocore.png"), Buffer.from(image.split(",")[1], "base64"));
  console.log("QR Pix salvo em .local/pix-evocore.png");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao gerar QR Pix.");
  process.exitCode = 1;
});
