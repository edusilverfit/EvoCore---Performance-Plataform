import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import MembershipPlans from "./index";

const { get, post, showError, showSuccess } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("../../services/api", () => ({ api: { get, post } }));
vi.mock("../../utils/toast", () => ({
  getErrorMessage: (error: unknown, fallback: string) =>
    error instanceof Error ? error.message : fallback,
  showError,
  showSuccess,
}));
vi.mock("../../components/ManagementLayout", () => ({
  default: ({ children, title }: { children: ReactNode; title: string }) => (
    <main><h1>{title}</h1>{children}</main>
  ),
}));

describe("MembershipPlans", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    get.mockResolvedValue({ data: { data: [] } });
    post.mockResolvedValue({ data: { success: true } });
  });

  it("loads and displays the existing plans", async () => {
    get.mockResolvedValueOnce({
      data: { data: [{ id: "plan-1", name: "Plano mensal", price: "129.90", durationMonths: 1, active: true }] },
    });
    render(<MembershipPlans />);

    expect(await screen.findByText("Plano mensal")).toBeInTheDocument();
    expect(screen.getByText("Ativo")).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith("/api/plans");
  });

  it("creates a plan and reloads the list", async () => {
    render(<MembershipPlans />);
    fireEvent.change(screen.getByLabelText("Nome do plano"), { target: { value: "Plano anual" } });
    fireEvent.change(screen.getByLabelText("Preço (R$)"), { target: { value: "999.90" } });
    fireEvent.change(screen.getByLabelText("Duração (meses)"), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar plano" }));

    await waitFor(() => expect(post).toHaveBeenCalledWith("/api/plans", {
      name: "Plano anual",
      price: 999.9,
      durationMonths: 12,
    }));
    expect(showSuccess).toHaveBeenCalledWith("Plano cadastrado com sucesso.");
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("rejects an invalid price before sending the request", async () => {
    render(<MembershipPlans />);
    fireEvent.change(screen.getByLabelText("Nome do plano"), { target: { value: "Plano teste" } });
    fireEvent.change(screen.getByLabelText("Preço (R$)"), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Duração (meses)"), { target: { value: "1" } });
    const form = screen.getByRole("button", { name: "Cadastrar plano" }).closest("form");
    fireEvent.submit(form!);

    expect(showError).toHaveBeenCalledWith("Informe um preço válido maior que zero.");
    expect(post).not.toHaveBeenCalled();
  });

  it("shows an error when loading plans fails", async () => {
    get.mockRejectedValueOnce(new Error("Falha ao carregar"));
    render(<MembershipPlans />);

    await waitFor(() => expect(showError).toHaveBeenCalledWith("Falha ao carregar"));
  });

  it("shows an empty state when no plans exist", async () => {
    render(<MembershipPlans />);
    expect(await screen.findByText("Nenhum plano cadastrado")).toBeInTheDocument();
  });
});
