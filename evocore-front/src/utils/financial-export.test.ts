import { describe, expect, it } from "vitest";
import { financialCsv } from "./financial-export";

describe("financialCsv", () => {
  it("formats Brazilian values and quoted names", () => {
    const csv = financialCsv([{ student: { user: { name: 'Ana "Nina"' } }, dueDate: "2026-06-10T12:00:00Z", amount: "123.50", status: "PAID" }], { PAID: "Pago" });
    expect(csv).toContain('"Ana ""Nina""";"10/06/2026";123,50;"Pago"');
    expect(csv.startsWith("\uFEFF")).toBe(true);
  });

  it("handles spreadsheet-like names as text", () => {
    const csv = financialCsv([{ student: { user: { name: "=Ana" } }, dueDate: "invalid", amount: 0, status: "UNKNOWN" }], {});
    expect(csv).toContain('"\'=Ana";"";0,00;"Indefinido"');
  });
});
