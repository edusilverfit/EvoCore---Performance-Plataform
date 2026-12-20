import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import GymRegistration from "./index";

const { postMock, navigateMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();
  return { ...actual, useNavigate: () => navigateMock };
});

vi.mock("../../services/api", () => ({ api: { post: postMock } }));

describe("GymRegistration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  function fillForm() {
    fireEvent.change(screen.getByLabelText("Nome da academia"), { target: { value: "Evo Fitness" } });
    fireEvent.change(screen.getByLabelText("Nome do responsável"), { target: { value: "Ana Silva" } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "ana@example.test" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "strongpass123" } });
    fireEvent.change(screen.getByLabelText("Confirmar senha"), { target: { value: "strongpass123" } });
  }

  it("submits the owner and gym data, stores the session and redirects", async () => {
    postMock.mockResolvedValue({
      data: {
        success: true,
        data: {
          token: "owner-token",
          user: { id: "owner-1", name: "Ana Silva", email: "ana@example.test", role: "ADMIN" },
          gym: { id: "gym-1", name: "Evo Fitness", slug: "evo-fitness-abc123" },
        },
      },
    });

    render(<MemoryRouter><GymRegistration /></MemoryRouter>);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Criar conta e academia" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/register-gym", {
        ownerName: "Ana Silva",
        email: "ana@example.test",
        password: "strongpass123",
        gymName: "Evo Fitness",
      });
      expect(navigateMock).toHaveBeenCalledWith("/gym-profile", { replace: true });
    });

    expect(localStorage.getItem("token")).toBe("owner-token");
    expect(localStorage.getItem("activeGymId")).toBe("gym-1");
    expect(JSON.parse(localStorage.getItem("user") ?? "null").role).toBe("ADMIN");
    expect(JSON.parse(localStorage.getItem("activeGym") ?? "null").slug).toBe("evo-fitness-abc123");
  });

  it("prevents submission when passwords do not match", async () => {
    render(<MemoryRouter><GymRegistration /></MemoryRouter>);
    fillForm();
    fireEvent.change(screen.getByLabelText("Confirmar senha"), { target: { value: "different123" } });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta e academia" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("As senhas não coincidem.");
    expect(postMock).not.toHaveBeenCalled();
  });

  it("shows the server error when registration is rejected", async () => {
    postMock.mockRejectedValue({ response: { data: { message: "E-mail já cadastrado." } } });

    render(<MemoryRouter><GymRegistration /></MemoryRouter>);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Criar conta e academia" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail já cadastrado.");
    expect(localStorage.getItem("token")).toBeNull();
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
