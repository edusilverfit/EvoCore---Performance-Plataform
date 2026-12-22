import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import PublicGymPage from "./index";

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock("react-router-dom", () => ({
  Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => <a href={to} {...props}>{children}</a>,
  useParams: () => ({ slug: "evo-fitness-123abc" }),
}));
vi.mock("../../services/api", () => ({ api: { get: getMock } }));

const gym = {
  name: "Evo Fitness",
  slug: "evo-fitness-123abc",
  description: "Treinamento de alta performance.",
  phone: "11999990000",
  email: "contato@evo.test",
  website: "https://evo.test",
  address: "Rua Central, 10",
  city: "Barretos",
  state: "SP",
  postalCode: "14700-000",
  instagram: "@evofitness",
  membershipPlans: [{ id: "plan-1", name: "Plano Mensal", price: "119.90", durationMonths: 1 }],
};

describe("PublicGymPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getMock.mockResolvedValue({ data: { success: true, data: gym } });
  });

  it("renders the academy identity, public details and its own active plans", async () => {
    render(<PublicGymPage />);
    expect(await screen.findByRole("heading", { level: 1, name: "Evo Fitness" })).toBeInTheDocument();
    expect(screen.getByText("Treinamento de alta performance.")).toBeInTheDocument();
    expect(screen.getByText("Plano Mensal")).toBeInTheDocument();
    expect(screen.getByText(/119,90/)).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledWith("/api/gyms/public/evo-fitness-123abc");
    expect(screen.getByRole("link", { name: /Criar conta de aluno/ })).toHaveAttribute(
      "href", "/academia/evo-fitness-123abc/cadastro?planId=plan-1"
    );
  });

  it("shows a not-found state for an unknown academy", async () => {
    getMock.mockRejectedValue({ response: { data: { message: "Academia não encontrada." } } });
    render(<PublicGymPage />);
    expect(await screen.findByRole("heading", { name: "Academia não encontrada" })).toBeInTheDocument();
  });

  it("shows a contact prompt when the academy has no active plans", async () => {
    getMock.mockResolvedValue({ data: { success: true, data: { ...gym, membershipPlans: [] } } });
    render(<PublicGymPage />);
    expect(await screen.findByText("Novos planos em breve")).toBeInTheDocument();
  });

  it("filters plans by duration", async () => {
    getMock.mockResolvedValue({ data: { success: true, data: {
      ...gym, membershipPlans: [...gym.membershipPlans, { id: "plan-2", name: "Plano Trimestral", price: 300, durationMonths: 3 }],
    } } });
    render(<PublicGymPage />);
    await screen.findByText("Plano Mensal");
    fireEvent.change(screen.getByLabelText("Duração do plano"), { target: { value: "3" } });
    expect(screen.getByText("Plano Trimestral")).toBeInTheDocument();
    expect(screen.queryByText("Plano Mensal")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Duração do plano"), { target: { value: "all" } });
    expect(screen.getByText("Plano Mensal")).toBeInTheDocument();
  });

  it("offers a selectable link when clipboard copying fails", async () => {
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error("Unavailable")) } });
    try {
      render(<PublicGymPage />);
      fireEvent.click(await screen.findByRole("button", { name: "Copiar link da academia" }));
      expect(await screen.findByLabelText("Copie o endereço da academia")).toHaveValue(
        `${window.location.origin}/academia/evo-fitness-123abc`
      );
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });
});
