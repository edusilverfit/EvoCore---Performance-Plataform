import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StudentRegistration from "./index";

const { postMock, getMock, navigateMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  getMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => navigateMock,
  useParams: () => ({ slug: "evo-fitness-123abc" }),
  Link: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("../../components/Logo", () => ({
  default: () => <div aria-label="Evocore" />,
}));

vi.mock("../../services/api", () => ({
  api: {
    get: getMock,
    post: postMock,
  },
}));

describe("StudentRegistration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    getMock.mockResolvedValue({ data: { success: true, data: { name: "Evo Fitness" } } });
  });

  function fillForm() {
    fireEvent.change(screen.getByPlaceholderText("Seu nome completo"), {
      target: { value: "Ana Silva" },
    });
    fireEvent.change(screen.getByPlaceholderText("voce@exemplo.com"), {
      target: { value: "ana@example.test" },
    });
    fireEvent.change(screen.getByPlaceholderText("Mínimo de 8 caracteres"), {
      target: { value: "senha-segura-123" },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite a senha novamente"), {
      target: { value: "senha-segura-123" },
    });
  }

  it("creates a student account, stores its session and displays the access QR code", async () => {
    const user = {
      id: "user-1",
      name: "Ana Silva",
      email: "ana@example.test",
      role: "STUDENT",
    };

    postMock.mockResolvedValue({
      data: {
        success: true,
        data: {
          user,
          token: "student-token",
          qrCode: "data:image/png;base64,qr-code",
        },
      },
    });

    render(<StudentRegistration />);
    await screen.findByText("Evo Fitness");
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Criar conta de aluno" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/register-student", {
        name: "Ana Silva",
        email: "ana@example.test",
        password: "senha-segura-123",
        gymSlug: "evo-fitness-123abc",
      });
    });

    expect(await screen.findByText("Conta criada com sucesso!")).toBeInTheDocument();
    expect(screen.getByText("Evo Fitness")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Seu QR Code de acesso" }))
      .toHaveAttribute("src", "data:image/png;base64,qr-code");
    expect(localStorage.getItem("token")).toBe("student-token");
    expect(JSON.parse(localStorage.getItem("user") ?? "null")).toEqual(user);

    fireEvent.click(screen.getByRole("button", { name: "Acessar meu portal" }));
    expect(navigateMock).toHaveBeenCalledWith("/student-portal", { replace: true });
  });

  it("prevents registration when the password confirmation does not match", async () => {
    render(<StudentRegistration />);
    await screen.findByText("Evo Fitness");
    fillForm();

    fireEvent.change(screen.getByPlaceholderText("Digite a senha novamente"), {
      target: { value: "outra-senha-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Criar conta de aluno" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("As senhas não coincidem.");
    expect(postMock).not.toHaveBeenCalled();
  });

  it("shows the API message when the email is already registered", async () => {
    postMock.mockRejectedValue({
      response: {
        data: {
          message: "E-mail já cadastrado.",
        },
      },
    });

    render(<StudentRegistration />);
    await screen.findByText("Evo Fitness");
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Criar conta de aluno" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail já cadastrado.");
    expect(localStorage.getItem("token")).toBeNull();
  });
});
