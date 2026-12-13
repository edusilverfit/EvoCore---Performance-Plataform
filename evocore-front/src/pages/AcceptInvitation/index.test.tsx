import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
} from "vitest";

import {
  render,
  screen,
  fireEvent,
  waitFor,
  act,
} from "@testing-library/react";

import AcceptInvitation from "./index";
import { api } from "../../services/api";

const { postMock, navigateMock, searchParamsGetMock } =
  vi.hoisted(() => ({
    postMock: vi.fn(),
    navigateMock: vi.fn(),
    searchParamsGetMock: vi.fn(),
  }));

vi.mock("../../services/api", () => ({
  api: {
    post: postMock,
  },
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("react-router-dom")>();

  return {
    ...actual,
    useNavigate: () => navigateMock,
    useSearchParams: () => [
      {
        get: searchParamsGetMock,
      },
    ],
  };
});

vi.mock("../../components/Logo", () => ({
  default: () => <div>Logo</div>,
}));

describe("AcceptInvitation", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    searchParamsGetMock.mockReturnValue("valid-token");
  });

  function renderComponent() {
    return render(<AcceptInvitation />);
  }

  function fillPasswords(
    password: string,
    confirmPassword: string
  ) {
    fireEvent.change(screen.getByPlaceholderText("Nova senha"), {
      target: { value: password },
    });

    fireEvent.change(
      screen.getByPlaceholderText("Confirme sua senha"),
      {
        target: { value: confirmPassword },
      }
    );
  }

  function submitForm() {
    const form = screen.getByRole("button", {
      name: "Ativar minha conta",
    }).closest("form");

    fireEvent.submit(form!);
  }

  it("deve renderizar o formulário de ativação", () => {
    renderComponent();

    expect(screen.getByText("Logo")).toBeInTheDocument();
    expect(screen.getByText("Ativar sua conta")).toBeInTheDocument();

    expect(
      screen.getByPlaceholderText("Nova senha")
    ).toBeInTheDocument();

    expect(
      screen.getByPlaceholderText("Confirme sua senha")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Ativar minha conta",
      })
    ).toBeEnabled();
  });

  it("deve exibir mensagem quando não existir token", () => {
    searchParamsGetMock.mockReturnValue(null);

    renderComponent();

    expect(
      screen.getByText("Link de convite inválido ou inexistente.")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button")
    ).toBeDisabled();
  });

  it("deve impedir o envio quando não existir token", async () => {
    searchParamsGetMock.mockReturnValue(null);

    renderComponent();

    fillPasswords("12345678", "12345678");

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Link de convite inválido ou inexistente."
    );

    expect(api.post).not.toHaveBeenCalled();
  });

  it("deve validar senha com menos de 8 caracteres", async () => {
    renderComponent();

    fillPasswords("1234567", "1234567");

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A senha deve ter pelo menos 8 caracteres."
    );

    expect(api.post).not.toHaveBeenCalled();
  });

  it("deve validar senha com mais de 72 caracteres", async () => {
    renderComponent();

    const longPassword = "a".repeat(73);

    fillPasswords(longPassword, longPassword);

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "A senha deve ter no máximo 72 caracteres."
    );

    expect(api.post).not.toHaveBeenCalled();
  });

  it("deve validar se as senhas são iguais", async () => {
    renderComponent();

    fillPasswords("12345678", "87654321");

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "As senhas não coincidem."
    );

    expect(api.post).not.toHaveBeenCalled();
  });

  it("deve ativar a conta e redirecionar para o login", async () => {
    postMock.mockResolvedValue({});

    renderComponent();

    fillPasswords("12345678", "12345678");

    submitForm();

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/instructor-invitations/accept",
        {
          token: "valid-token",
          password: "12345678",
        }
      );
    });

    expect(navigateMock).toHaveBeenCalledWith("/login", {
      replace: true,
      state: {
        success:
          "Conta ativada com sucesso! Faça login para continuar.",
      },
    });
  });

  it("deve exibir estado de carregamento durante a requisição", async () => {
    let resolveRequest!: (value: unknown) => void;

    postMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    renderComponent();

    fillPasswords("12345678", "12345678");

    submitForm();

    expect(
      screen.getByRole("button", {
        name: "Ativando conta...",
      })
    ).toBeDisabled();

    expect(
      screen.getByPlaceholderText("Nova senha")
    ).toBeDisabled();

    expect(
      screen.getByPlaceholderText("Confirme sua senha")
    ).toBeDisabled();

    await act(async () => {
      resolveRequest({});
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled();
    });
  });

  it("deve exibir mensagem retornada pela API quando ocorrer um erro", async () => {
    postMock.mockRejectedValue({
      response: {
        data: {
          message: "Convite expirado.",
        },
      },
    });

    renderComponent();

    fillPasswords("12345678", "12345678");

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Convite expirado."
    );

    expect(navigateMock).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Ativar minha conta",
        })
      ).toBeEnabled();
    });
  });

  it("deve exibir mensagem padrão quando a API não retornar uma mensagem de erro", async () => {
    postMock.mockRejectedValue({});

    renderComponent();

    fillPasswords("12345678", "12345678");

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível ativar sua conta."
    );

    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("deve limpar o erro anterior ao enviar novamente", async () => {
    postMock
      .mockRejectedValueOnce({})
      .mockResolvedValueOnce({});

    renderComponent();

    fillPasswords("12345678", "12345678");

    submitForm();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível ativar sua conta."
    );

    submitForm();

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalled();
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});