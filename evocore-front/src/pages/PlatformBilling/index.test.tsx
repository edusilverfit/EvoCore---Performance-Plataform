import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PlatformBilling from ".";
import { api } from "../../services/api";

vi.mock("../../services/api", () => ({ api: { get: vi.fn(), patch: vi.fn() } }));
vi.mock("../../components/ManagementLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

describe("Assinatura EvoCore", () => {
  it("shows an invoice and saves the chosen payment method without marking it paid", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: [{
      id: "invoice-1", period: "2026-12", amount: "199.90", dueDate: "2026-12-25T12:00:00Z",
      status: "PENDING", paymentMethod: null, pixKey: "chave-exemplo", creditUrl: null, debitUrl: null,
    }] } });
    vi.mocked(api.patch).mockResolvedValue({ data: { success: true } });
    render(<PlatformBilling />);
    expect(await screen.findByText("Fatura 2026-12")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Forma de pagamento"), { target: { value: "PIX" } });
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith("/api/platform-invoices/invoice-1/method", { paymentMethod: "PIX" }));
    expect(await screen.findByText("Chave Pix: chave-exemplo")).toBeInTheDocument();
    expect(screen.getByText("Pendente")).toBeInTheDocument();
  });
});
