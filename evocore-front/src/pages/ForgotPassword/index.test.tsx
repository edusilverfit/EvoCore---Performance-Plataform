import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPassword from "./index";

const { postMock } = vi.hoisted(() => ({ postMock: vi.fn() }));

vi.mock("react-router-dom", () => ({
  Link: ({ children, to, ...props }: any) => <a href={to} {...props}>{children}</a>,
}));
vi.mock("../../components/Logo", () => ({
  default: () => <div aria-label="Evocore" />,
}));
vi.mock("../../services/api", () => ({
  api: { post: postMock },
}));

describe("ForgotPassword", () => {
  beforeEach(() => vi.clearAllMocks());

  it("submits the email and displays the non-enumerating response", async () => {
    postMock.mockResolvedValue({
      data: {
        success: true,
        message: "Se o endereço estiver cadastrado, você receberá instruções para redefinir sua senha.",
      },
    });

    render(<ForgotPassword />);
    fireEvent.change(screen.getByPlaceholderText("voce@exemplo.com"), {
      target: { value: "person@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar instruções" }));

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/auth/forgot-password", {
        email: "person@example.test",
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Se o endereço estiver cadastrado, você receberá instruções"
    );
    expect(screen.getByRole("link", { name: "Voltar ao login" })).toHaveAttribute("href", "/login");
  });

  it("shows an API error and allows the user to retry", async () => {
    postMock
      .mockRejectedValueOnce({
        response: { data: { message: "Serviço temporariamente indisponível." } },
      })
      .mockResolvedValueOnce({ data: {} });

    render(<ForgotPassword />);
    fireEvent.change(screen.getByPlaceholderText("voce@exemplo.com"), {
      target: { value: "person@example.test" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar instruções" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Serviço temporariamente indisponível."
    );

    fireEvent.click(screen.getByRole("button", { name: "Enviar instruções" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Se o endereço estiver cadastrado"
    );
    expect(postMock).toHaveBeenCalledTimes(2);
  });
});
