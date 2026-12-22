import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Login from "./login";

const { postMock, navigateMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react-router-dom")>();

  return {
    ...actual,
    useNavigate: () => navigateMock,
    Link: ({ children, to, ...props }: any) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

vi.mock("../../components/Logo", () => ({
  default: () => <div aria-label="Evocore" />,
}));

vi.mock("../../services/api", () => ({
  api: {
    post: postMock,
  },
}));

describe("Login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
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

  it("shows separate registration links for students and instructors", () => {
    render(<Login />);

    expect(screen.getByRole("link", { name: "Criar conta de aluno" }))
      .toHaveAttribute("href", "/student-registration");
    expect(screen.getByRole("link", { name: "Solicitar cadastro" }))
      .toHaveAttribute("href", "/instructor-registration");
    expect(screen.getByRole("link", { name: "Esqueci minha senha" }))
      .toHaveAttribute("href", "/forgot-password");
  });

  it("stores the session and navigates an admin to the dashboard", async () => {
    const user = {
      id: "user-1",
      name: "Admin",
      email: "admin@evocore.test",
      role: "ADMIN",
    };

    postMock.mockResolvedValue({
      data: {
        token: "signed-token",
        user,
      },
    });

    render(<Login />);
    submitCredentials();

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/login", {
        email: "admin@evocore.test",
        password: "password123",
      });
      expect(navigateMock).toHaveBeenCalledWith("/dashboard");
    });

    expect(localStorage.getItem("token")).toBe("signed-token");
    expect(JSON.parse(localStorage.getItem("user") ?? "null")).toEqual(user);
  });

  it("sends student users directly to the student portal after login", async () => {
    postMock.mockResolvedValue({
      data: {
        token: "student-token",
        user: {
          id: "student-user-1",
          name: "Ana",
          email: "ana@example.test",
          role: "STUDENT",
        },
      },
    });

    render(<Login />);
    submitCredentials();

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/student-portal");
    });
  });

  it("sends instructor users to their default area after login", async () => {
    postMock.mockResolvedValue({
      data: {
        token: "instructor-token",
        user: {
          id: "instructor-1",
          name: "Instrutor",
          email: "instructor@example.test",
          role: "INSTRUCTOR",
        },
      },
    });

    render(<Login />);
    submitCredentials();

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/workouts");
    });
  });

  it("shows the server message when credentials are rejected", async () => {
    postMock.mockRejectedValue({
      response: {
        data: {
          message: "Credenciais inválidas",
        },
      },
    });

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Credenciais inválidas"
    );
    expect(navigateMock).not.toHaveBeenCalled();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("shows an error when the server response does not contain a token", async () => {
    postMock.mockResolvedValue({
      data: {
        user: { name: "Admin" },
      },
    });

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Resposta inválida do servidor"
    );
    expect(navigateMock).not.toHaveBeenCalled();
    expect(localStorage.getItem("token")).toBeNull();
  });

  it("disables the form and displays a loading message while logging in", async () => {
    let resolveLogin!: (value: unknown) => void;

    postMock.mockReturnValue(
      new Promise((resolve) => {
        resolveLogin = resolve;
      })
    );

    render(<Login />);
    submitCredentials();

    expect(screen.getByRole("button", { name: "Entrando..." })).toBeDisabled();
    expect(screen.getByPlaceholderText("Email")).toBeDisabled();
    expect(screen.getByPlaceholderText("Senha")).toBeDisabled();

    resolveLogin({
      data: {
        token: "signed-token",
        user: { name: "Admin", role: "ADMIN" },
      },
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/dashboard");
    });
  });

  it("clears the previous error when submitting the form again", async () => {
    postMock
      .mockRejectedValueOnce(new Error("Falha na conexão"))
      .mockResolvedValueOnce({
        data: {
          token: "signed-token",
          user: { name: "Admin", role: "ADMIN" },
        },
      });

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Falha na conexão"
    );

    submitCredentials();

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith("/dashboard");
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows the Error message when the login request fails", async () => {
    postMock.mockRejectedValue(new Error("Falha na conexão"));

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Falha na conexão"
    );
    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("uses the Error message when the server message is empty", async () => {
    const error = Object.assign(new Error("Falha interna"), {
      response: {
        data: {
          message: "",
        },
      },
    });

    postMock.mockRejectedValue(error);

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Falha interna"
    );
  });

  it("shows the default error message when the rejection is null", async () => {
    postMock.mockRejectedValue(null);

    render(<Login />);
    submitCredentials();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Erro ao fazer login"
    );
    expect(navigateMock).not.toHaveBeenCalled();
  });
});
