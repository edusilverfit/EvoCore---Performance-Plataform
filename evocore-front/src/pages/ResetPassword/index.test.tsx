import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ResetPassword from "./index";

const { postMock, searchParamsMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  searchParamsMock: vi.fn(),
}));

vi.mock("react-router-dom", () => ({
  useSearchParams: () => [searchParamsMock()],
  Link: ({ children, to, ...props }: any) => <a href={to} {...props}>{children}</a>,
}));
vi.mock("../../components/Logo", () => ({
  default: () => <div aria-label="Evocore" />,
}));
vi.mock("../../services/api", () => ({
  api: { post: postMock },
}));

describe("ResetPassword", () => {
  const validToken = "a".repeat(64);

  beforeEach(() => {
    vi.clearAllMocks();
    searchParamsMock.mockReturnValue(new URLSearchParams(`?token=${validToken}`));
    postMock.mockResolvedValue({ data: { success: true } });
  });

  function fillForm(password = "new-password-123", confirmation = password) {
    fireEvent.change(screen.getByPlaceholderText("Mínimo de 8 caracteres"), {
      target: { value: password },
    });
    fireEvent.change(screen.getByPlaceholderText("Digite a senha novamente"), {
      target: { value: confirmation },
    });
  }

  it("submits the reset token and replacement password", async () => {
    render(<ResetPassword />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/reset-password", {
        token: validToken,
        newPassword: "new-password-123",
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Sua senha foi atualizada"
    );
    expect(screen.getByRole("link", { name: "Ir para o login" })).toHaveAttribute("href", "/login");
  });

  it("does not submit when the token is missing or malformed", () => {
    searchParamsMock.mockReturnValue(new URLSearchParams("?token=invalid"));
    render(<ResetPassword />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "O link de redefinição é inválido ou expirou."
    );
    expect(screen.getByRole("link", { name: "Solicitar um novo link" })).toHaveAttribute(
      "href",
      "/forgot-password"
    );
    expect(postMock).not.toHaveBeenCalled();
  });

  it("validates minimum password length and matching confirmation", async () => {
    render(<ResetPassword />);
    fillForm("short", "short");
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A senha deve conter pelo menos 8 caracteres."
    );
    expect(postMock).not.toHaveBeenCalled();

    fillForm("new-password-123", "different-password");
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "As senhas não coincidem."
    );
    expect(postMock).not.toHaveBeenCalled();
  });

  it("rejects passwords exceeding bcrypt's byte limit", async () => {
    render(<ResetPassword />);
    const oversized = "á".repeat(40);
    fillForm(oversized, oversized);
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A senha deve conter no máximo 72 bytes."
    );
    expect(postMock).not.toHaveBeenCalled();
  });

  it("shows the server error when the reset token has expired", async () => {
    postMock.mockRejectedValue({
      response: { data: { message: "O link de redefinição é inválido ou expirou." } },
    });
    render(<ResetPassword />);
    fillForm();
    fireEvent.click(screen.getByRole("button", { name: "Redefinir senha" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "O link de redefinição é inválido ou expirou."
    );
  });
});
