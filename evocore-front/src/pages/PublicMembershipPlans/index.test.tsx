import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import PublicMembershipPlans from "./index";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("../../services/api", () => ({ api: { get } }));

function renderPlans() {
  return render(<MemoryRouter><PublicMembershipPlans /></MemoryRouter>);
}

describe("PublicMembershipPlans", () => {
  beforeEach(() => { get.mockReset(); });

  it("shows loading then the available plans", async () => {
    let resolve!: (value: unknown) => void;
    get.mockReturnValue(new Promise((done) => { resolve = done; }));
    renderPlans();
    expect(screen.getByRole("status")).toHaveTextContent("Carregando planos");
    resolve({ data: { data: [{ id: "test", name: "Plano Teste", price: 99, durationMonths: 1 }] } });
    expect(await screen.findByRole("heading", { name: "Plano Teste" })).toBeInTheDocument();
    expect(screen.getByText(/99,00/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Criar conta de aluno" })).toHaveAttribute("href", "/student-registration");
  });

  it("shows the empty state", async () => {
    get.mockResolvedValue({ data: { data: [] } });
    renderPlans();
    expect(await screen.findByText(/Nenhum plano disponível/)).toBeInTheDocument();
  });

  it("shows an error when loading fails", async () => {
    get.mockRejectedValue(new Error("offline"));
    renderPlans();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar os planos");
  });
});
