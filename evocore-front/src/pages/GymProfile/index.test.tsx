import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import GymProfilePage from "./index";

const { getMock, patchMock, navigateMock } = vi.hoisted(() => ({
  getMock: vi.fn(),
  patchMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => navigateMock };
});
vi.mock("../../services/api", () => ({ api: { get: getMock, patch: patchMock } }));
vi.mock("../../components/ManagementLayout", () => ({
  default: ({ title, children }: { title: string; children: ReactNode }) => (
    <main><h1>{title}</h1>{children}</main>
  ),
}));

const gym = {
  id: "gym-1",
  name: "Evo Fitness",
  slug: "evo-fitness-123abc",
  description: "Academia de treinamento",
  phone: "11999990000",
  email: "contato@evo.test",
  website: "https://evo.test",
  address: "Rua Central, 10",
  city: "Barretos",
  state: "SP",
  postalCode: "14700-000",
  instagram: "@evofitness",
};

describe("GymProfilePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getMock.mockResolvedValue({ data: { success: true, data: gym } });
  });

  it("loads and displays the current gym profile", async () => {
    render(<MemoryRouter><GymProfilePage /></MemoryRouter>);
    expect(await screen.findByDisplayValue("Evo Fitness")).toBeInTheDocument();
    expect(screen.getByDisplayValue("evo-fitness-123abc")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Barretos")).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledWith("/api/gyms/me");
  });

  it("saves the updated profile and stores the active gym summary", async () => {
    patchMock.mockResolvedValue({ data: { success: true, data: { ...gym, name: "Evo Fitness Center" } } });
    render(<MemoryRouter><GymProfilePage /></MemoryRouter>);
    const nameInput = await screen.findByLabelText("Nome da academia *");
    fireEvent.change(nameInput, { target: { value: "Evo Fitness Center" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar e continuar" }));

    await waitFor(() => {
      expect(patchMock).toHaveBeenCalledWith("/api/gyms/me", expect.objectContaining({ name: "Evo Fitness Center" }));
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Dados da academia salvos com sucesso.");
    expect(JSON.parse(localStorage.getItem("activeGym") ?? "null").name).toBe("Evo Fitness Center");
  });

  it("shows a load error when the profile cannot be retrieved", async () => {
    getMock.mockRejectedValue({ response: { data: { message: "Academia não encontrada." } } });
    render(<MemoryRouter><GymProfilePage /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Academia não encontrada.");
  });
});
