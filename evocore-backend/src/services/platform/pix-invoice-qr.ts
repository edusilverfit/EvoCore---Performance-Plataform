import QRCode from "qrcode";

function field(id: string, value: string) {
  return id + String(value.length).padStart(2, "0") + value;
}

function merchantText(value: string, limit: number) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toUpperCase().replace(/[^A-Z0-9 ]/g, "").trim().slice(0, limit);
}

function crc16(value: string) {
  let crc = 0xffff;
  for (const byte of Buffer.from(value, "ascii")) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export async function createInvoicePixQr(input: {
  key: string; amount: number; name: string; city: string; invoiceId: string;
}) {
  const name = merchantText(input.name, 25);
  const city = merchantText(input.city, 15);
  const key = /^\d{3}\.\d{3}\.\d{3}-\d{2}$/.test(input.key)
    ? input.key.replace(/\D/g, "") : input.key.trim();
  const txid = input.invoiceId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 25);
  if (!name || !city || !key || key.length > 77 || !txid || !Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Dados insuficientes para gerar o QR Pix.");
  }
  const account = field("00", "br.gov.bcb.pix") + field("01", key);
  const base = field("00", "01") + field("26", account) + field("52", "0000")
    + field("53", "986") + field("54", input.amount.toFixed(2)) + field("58", "BR")
    + field("59", name) + field("60", city) + field("62", field("05", txid)) + "6304";
  const payload = base + crc16(base);
  const image = await QRCode.toDataURL(payload, { errorCorrectionLevel: "M", margin: 3, width: 320 });
  return { payload, image };
}
