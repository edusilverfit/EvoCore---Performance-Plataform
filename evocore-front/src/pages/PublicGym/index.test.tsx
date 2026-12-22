import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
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
    expect(screen.getByRole("link", { name: "Seja professor" })).toHaveAttribute("href", "/instructor-registration?gymSlug=evo-fitness-123abc");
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
});
