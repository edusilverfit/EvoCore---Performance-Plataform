import { describe, expect, it } from "vitest";
import { createInvoicePixQr } from "./pix-invoice-qr";

describe("Pix da fatura", () => {
  it("generates an image and copy-and-paste payload with the invoice amount", async () => {
    const result = await createInvoicePixQr({
      key: "123.456.789-09", amount: 350, name: "José Silva", city: "São Paulo",
      invoiceId: "12345678-1234-1234-1234-123456789abc",
    });
    expect(result.image).toMatch(/^data:image\/png;base64,/);
    expect(result.payload).toContain("011112345678909");
    expect(result.payload).toContain("5406350.00");
    expect(result.payload).toContain("6009SAO PAULO");
    expect(result.payload).toMatch(/6304[0-9A-F]{4}$/);
  });
});
