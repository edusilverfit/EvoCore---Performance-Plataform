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

import InstructorRegistration from "./index";
import { api } from "../../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

const {
  postMock,
  getErrorMessageMock,
  showErrorMock,
  showSuccessMock,
} = vi.hoisted(() => ({
  postMock: vi.fn(),
  getErrorMessageMock: vi.fn(),
  showErrorMock: vi.fn(),
  showSuccessMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: {
    post: postMock,
  },
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: getErrorMessageMock,
  showError: showErrorMock,
  showSuccess: showSuccessMock,
}));

vi.mock("../../components/Logo", () => ({
  default: () => <div>Logo</div>,
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("react-router-dom")>();

  return {
    ...actual,
    Link: ({
      children,
      to,
      ...props
    }: React.PropsWithChildren<{ to: string }>) => (
      <a href={to} {...props}>
        {children}
      </a>
    ),
  };
});

describe("InstructorRegistration", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    getErrorMessageMock.mockReturnValue(
      "Não foi possível enviar sua solicitação."
    );
  });

  function renderComponent(withGymSlug = true) {
    window.history.replaceState({}, "", withGymSlug ? "/instructor-registration?gymSlug=studio-demo" : "/instructor-registration");
    return render(<InstructorRegistration />);
  }

  function fillForm() {
    fireEvent.change(
      screen.getByPlaceholderText("Nome completo"),
      {
        target: { value: "João da Silva" },
      }
    );

    fireEvent.change(
      screen.getByPlaceholderText("E-mail"),
      {
        target: { value: "joao@email.com" },
      }
    );

    fireEvent.change(
      screen.getByPlaceholderText("Especialidade"),
      {
        target: { value: "Musculação" },
      }
    );
  }

  function submitForm() {
    const form = screen
      .getByRole("button", {
        name: "Solicitar cadastro",
      })
      .closest("form");

    fireEvent.submit(form!);
  }

  it("deve renderizar o formulário de cadastro", () => {
    renderComponent();

    expect(screen.getByText("Logo")).toBeInTheDocument();

    expect(
      screen.getByText("Cadastro de professor")
    ).toBeInTheDocument();

    expect(
      screen.getByPlaceholderText("Nome completo")
    ).toBeInTheDocument();

    expect(
      screen.getByPlaceholderText("E-mail")
    ).toBeInTheDocument();

    expect(
      screen.getByPlaceholderText("Especialidade")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Solicitar cadastro",
      })
    ).toBeEnabled();
  });


  it("exige um link associado a uma academia antes de enviar a solicitação", () => {
    renderComponent(false);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Acesse pelo link de cadastro fornecido pela academia."
    );
    expect(
      screen.getByRole("button", { name: "Solicitar cadastro" })
    ).toBeDisabled();
  });

  it("deve renderizar o link para login", () => {
    renderComponent();

    const loginLink = screen.getByRole("link", {
      name: "Entrar",
    });

    expect(loginLink).toHaveAttribute("href", "/login");
  });

  it("deve enviar os dados e exibir a confirmação de sucesso", async () => {
    postMock.mockResolvedValue({});

    renderComponent();

    fillForm();

    submitForm();

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/api/instructor-registration-requests",
        {
          name: "João da Silva",
          email: "joao@email.com",
          specialty: "Musculação",
          gymSlug: "studio-demo",
        }
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Solicitação enviada com sucesso!"
    );

    expect(
      await screen.findByText("Solicitação enviada!")
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        /aguardando a aprovação do administrador/
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "Voltar ao login",
      })
    ).toHaveAttribute("href", "/login");
  });

  it("deve exibir o estado de carregamento durante o envio", async () => {
    let resolveRequest!: (value: unknown) => void;

    postMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    renderComponent();

    fillForm();

    submitForm();

    expect(
      screen.getByRole("button", {
        name: "Enviando...",
      })
    ).toBeDisabled();

    expect(
      screen.getByPlaceholderText("Nome completo")
    ).toBeDisabled();

    expect(
      screen.getByPlaceholderText("E-mail")
    ).toBeDisabled();

    expect(
      screen.getByPlaceholderText("Especialidade")
    ).toBeDisabled();

    await act(async () => {
      resolveRequest({});
    });

    await waitFor(() => {
      expect(
        screen.getByText("Solicitação enviada!")
      ).toBeInTheDocument();
    });
  });

  it("deve exibir mensagem de erro quando a API falhar", async () => {
    const error = new Error("Erro na requisição");

    postMock.mockRejectedValue(error);

    getErrorMessageMock.mockReturnValue(
      "E-mail já cadastrado."
    );

    renderComponent();

    fillForm();

    submitForm();

    await waitFor(() => {
      expect(getErrorMessage).toHaveBeenCalledWith(
        error,
        "Não foi possível enviar sua solicitação."
      );
    });

    expect(showError).toHaveBeenCalledWith(
      "E-mail já cadastrado."
    );

    expect(
      screen.getByText("Cadastro de professor")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Solicitar cadastro",
      })
    ).toBeEnabled();
  });

  it("deve utilizar a mensagem padrão quando ocorrer um erro sem mensagem específica", async () => {
    postMock.mockRejectedValue({});

    getErrorMessageMock.mockReturnValue(
      "Não foi possível enviar sua solicitação."
    );

    renderComponent();

    fillForm();

    submitForm();

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível enviar sua solicitação."
      );
    });

    expect(getErrorMessage).toHaveBeenCalledWith(
      {},
      "Não foi possível enviar sua solicitação."
    );
  });

  it("deve permitir preencher todos os campos", () => {
    renderComponent();

    fillForm();

    expect(
      screen.getByPlaceholderText("Nome completo")
    ).toHaveValue("João da Silva");

    expect(
      screen.getByPlaceholderText("E-mail")
    ).toHaveValue("joao@email.com");

    expect(
      screen.getByPlaceholderText("Especialidade")
    ).toHaveValue("Musculação");
  });
});