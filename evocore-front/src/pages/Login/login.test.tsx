import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "./login";

const { navigateMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => navigateMock,
}));

vi.mock("../../components/Logo", () => ({
  default: () => <div aria-label="Evocore" />,
}));

describe("Login", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  function submitCredentials() {
    fireEvent.change(screen.getByPlaceholderText("Email"), {
      target: { value: "admin@evocore.test" },
    });
    fireEvent.change(screen.getByPlaceholderText("Senha"), {
      target: { value: "password123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  }

  it("stores the session and navigates to the dashboard after a successful login", async () => {
    const user = {
      id: "user-1",
      name: "Admin",
      email: "admin@evocore.test",
      role: "ADMIN",
    };
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({ token: "signed-token", user }),
    });

    render(<Login />);
    submitCredentials();

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/dashboard");
    });
    expect(localStorage.getItem("token")).toBe("signed-token");
    expect(JSON.parse(localStorage.getItem("user") ?? "null")).toEqual(user);
  });

  it("shows the server message when credentials are rejected", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ message: "Credenciais inválidas" }),
    });

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Credenciais inválidas"
    );
    expect(navigateMock).not.toHaveBeenCalled();
    expect(localStorage.getItem("token")).toBeNull();
  });
});
