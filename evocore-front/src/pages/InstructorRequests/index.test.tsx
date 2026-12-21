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

import InstructorRequests from "./index";
import { api } from "../../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

const {
  getMock,
  patchMock,
  getErrorMessageMock,
  showErrorMock,
  showSuccessMock,
} = vi.hoisted(() => ({
  getMock: vi.fn(),
  patchMock: vi.fn(),
  getErrorMessageMock: vi.fn(),
  showErrorMock: vi.fn(),
  showSuccessMock: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: {
    get: getMock,
    patch: patchMock,
  },
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: getErrorMessageMock,
  showError: showErrorMock,
  showSuccess: showSuccessMock,
}));

vi.mock("../../components/ManagementLayout", () => ({
  default: ({
    children,
    title,
    description,
  }: React.PropsWithChildren<{
    title: string;
    description: string;
  }>) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </div>
  ),
}));

const pendingRequest = {
  id: "1",
  name: "João Silva",
  email: "joao@email.com",
  specialty: "Musculação",
  status: "PENDING" as const,
  createdAt: "2026-01-10T12:00:00.000Z",
  reviewedAt: null,
};

const approvedRequest = {
  id: "2",
  name: "Maria Souza",
  email: "maria@email.com",
  specialty: "Pilates",
  status: "APPROVED" as const,
  createdAt: "2026-01-05T12:00:00.000Z",
  reviewedAt: "2026-01-12T12:00:00.000Z",
};

const rejectedRequest = {
  id: "3",
  name: "Pedro Santos",
  email: "pedro@email.com",
  specialty: "Funcional",
  status: "REJECTED" as const,
  createdAt: "2026-01-03T12:00:00.000Z",
  reviewedAt: null,
};

function mockRequests(requests: unknown[]) {
  getMock.mockResolvedValue({
    data: {
      data: requests,
    },
  });
}

function renderComponent() {
  return render(<InstructorRequests />);
}

async function renderWithRequests(requests: unknown[]) {
  mockRequests(requests);

  renderComponent();

  await waitFor(() => {
    expect(getMock).toHaveBeenCalled();
  });
}

describe("InstructorRequests", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(window, "confirm").mockReturnValue(true);

    getErrorMessageMock.mockImplementation(
      (_error, fallback) => fallback
    );

    mockRequests([]);
  });

  it("deve renderizar o título e a descrição da página", async () => {
    await renderWithRequests([]);

    expect(
      screen.getByText("Solicitações de Professores")
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Gerencie os pedidos de cadastro de novos professores no EvoCore."
      )
    ).toBeInTheDocument();
  });

  it("deve exibir o estado de carregamento", async () => {
    let resolveRequest!: (value: unknown) => void;

    getMock.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve;
      })
    );

    renderComponent();

    expect(
      screen.getByText("Carregando solicitações...")
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /Atualizar/,
      })
    ).toBeDisabled();

    await act(async () => {
      resolveRequest({
        data: {
          data: [],
        },
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByText("Carregando solicitações...")
      ).not.toBeInTheDocument();
    });
  });

  it("deve exibir mensagem quando não existirem solicitações", async () => {
    await renderWithRequests([]);

    expect(
      await screen.findByText(
        "Nenhuma solicitação encontrada"
      )
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Quando alguém solicitar cadastro como professor, o pedido aparecerá aqui."
      )
    ).toBeInTheDocument();

   expect(screen.getAllByText("0")).toHaveLength(2);
  });

  it("deve exibir erro quando a API falhar ao carregar solicitações", async () => {
    getMock.mockRejectedValue(new Error("Erro na API"));

    renderComponent();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar as solicitações."
    );

    expect(showError).toHaveBeenCalledWith(
      "Não foi possível carregar as solicitações."
    );

    expect(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    ).toBeInTheDocument();
  });

  it("deve utilizar a mensagem personalizada retornada pelo tratamento de erro", async () => {
    getMock.mockRejectedValue(new Error("Erro"));

    getErrorMessageMock.mockReturnValue(
      "Falha de conexão com o servidor."
    );

    renderComponent();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Falha de conexão com o servidor."
    );

    expect(showError).toHaveBeenCalledWith(
      "Falha de conexão com o servidor."
    );

    expect(getErrorMessage).toHaveBeenCalledWith(
      expect.any(Error),
      "Não foi possível carregar as solicitações."
    );
  });

  it("deve tratar resposta inválida da API", async () => {
    getMock.mockResolvedValue({
      data: {
        data: null,
      },
    });

    renderComponent();

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não foi possível carregar as solicitações."
    );

    expect(getErrorMessage).toHaveBeenCalledWith(
      expect.any(Error),
      "Não foi possível carregar as solicitações."
    );
  });

  it("deve tentar novamente após um erro", async () => {
    getMock
      .mockRejectedValueOnce(new Error("Erro"))
      .mockResolvedValueOnce({
        data: {
          data: [pendingRequest],
        },
      });

    renderComponent();

    expect(await screen.findByRole("alert")).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    );

    expect(
      await screen.findByText("João Silva")
    ).toBeInTheDocument();

    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it("deve atualizar a lista de solicitações", async () => {
    getMock
      .mockResolvedValueOnce({
        data: {
          data: [],
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [pendingRequest],
        },
      });

    renderComponent();

    await screen.findByText(
      "Nenhuma solicitação encontrada"
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: /Atualizar/,
      })
    );

    expect(
      await screen.findByText("João Silva")
    ).toBeInTheDocument();

    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it("deve exibir solicitações e seus respectivos status", async () => {
    await renderWithRequests([
      pendingRequest,
      approvedRequest,
      rejectedRequest,
    ]);

    expect(
      screen.getByText("João Silva")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Maria Souza")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Pedro Santos")
    ).toBeInTheDocument();

    expect(screen.getByText("Pendente")).toBeInTheDocument();
    expect(screen.getByText("Aprovada")).toBeInTheDocument();
    expect(screen.getByText("Rejeitada")).toBeInTheDocument();

    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("3")).toBeInTheDocument();
  });

  it("deve exibir os dados completos das solicitações", async () => {
    await renderWithRequests([pendingRequest]);

    expect(
      screen.getByText("joao@email.com")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Especialidade: Musculação")
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Solicitação em/)
    ).toBeInTheDocument();
  });

  it("deve exibir a data de análise de solicitações revisadas", async () => {
    await renderWithRequests([
      approvedRequest,
      rejectedRequest,
    ]);

    expect(
      screen.getByText(/Analisada em/)
    ).toBeInTheDocument();

    expect(
      screen.getByText("Maria Souza")
    ).toBeInTheDocument();
  });

  it("não deve exibir ações de aprovação para solicitações já analisadas", async () => {
    await renderWithRequests([
      approvedRequest,
      rejectedRequest,
    ]);

    expect(
      screen.queryByRole("button", {
        name: "Aprovar e enviar convite",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Rejeitar",
      })
    ).not.toBeInTheDocument();
  });

  it("deve cancelar a aprovação quando o usuário não confirmar", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);

    await renderWithRequests([pendingRequest]);

    const approveButton = await screen.findByRole("button", {
      name: "Aprovar e enviar convite",
    });
    fireEvent.click(approveButton);

    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining("João Silva")
    );

    expect(api.patch).not.toHaveBeenCalled();
  });

  it("deve aprovar uma solicitação e atualizar a lista", async () => {
    mockRequests([pendingRequest]);

    getMock
      .mockResolvedValueOnce({
        data: {
          data: [pendingRequest],
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [approvedRequest],
        },
      });

    patchMock.mockResolvedValue({});

    renderComponent();

    await screen.findByText("João Silva");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Aprovar e enviar convite",
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/instructor-registration-requests/1/approve"
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Solicitação aprovada e convite enviado por e-mail."
    );

    await waitFor(() => {
      expect(getMock).toHaveBeenCalledTimes(2);
    });

    expect(
      await screen.findByText("Maria Souza")
    ).toBeInTheDocument();
  });

  it("deve exibir erro quando a aprovação falhar", async () => {
    patchMock.mockRejectedValue(new Error("Erro"));

    await renderWithRequests([pendingRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Aprovar e enviar convite",
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível aprovar a solicitação."
      );
    });

    expect(getErrorMessage).toHaveBeenCalledWith(
      expect.any(Error),
      "Não foi possível aprovar a solicitação."
    );

    expect(
      screen.getByRole("button", {
        name: "Aprovar e enviar convite",
      })
    ).toBeEnabled();
  });

  it("deve cancelar a rejeição quando o usuário não confirmar", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);

    await renderWithRequests([pendingRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Rejeitar",
      })
    );

    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining("João Silva")
    );

    expect(api.patch).not.toHaveBeenCalled();
  });

  it("deve rejeitar uma solicitação e atualizar a lista", async () => {
    mockRequests([pendingRequest]);

    getMock
      .mockResolvedValueOnce({
        data: {
          data: [pendingRequest],
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [rejectedRequest],
        },
      });

    patchMock.mockResolvedValue({});

    renderComponent();

    await screen.findByText("João Silva");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Rejeitar",
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/instructor-registration-requests/1/reject"
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Solicitação rejeitada com sucesso."
    );

    await waitFor(() => {
      expect(getMock).toHaveBeenCalledTimes(2);
    });

    expect(
      await screen.findByText("Pedro Santos")
    ).toBeInTheDocument();
  });

  it("deve exibir erro quando a rejeição falhar", async () => {
    patchMock.mockRejectedValue(new Error("Erro"));

    await renderWithRequests([pendingRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Rejeitar",
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível rejeitar a solicitação."
      );
    });

    expect(getErrorMessage).toHaveBeenCalledWith(
      expect.any(Error),
      "Não foi possível rejeitar a solicitação."
    );

    expect(
      screen.getByRole("button", {
        name: "Rejeitar",
      })
    ).toBeEnabled();
  });

  it("deve cancelar o reenvio de convite quando não houver confirmação", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);

    await renderWithRequests([approvedRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Reenviar convite",
      })
    );

    expect(window.confirm).toHaveBeenCalledWith(
      expect.stringContaining("maria@email.com")
    );

    expect(api.patch).not.toHaveBeenCalled();
  });

  it("deve reenviar convite e atualizar a lista", async () => {
    getMock
      .mockResolvedValueOnce({
        data: {
          data: [approvedRequest],
        },
      })
      .mockResolvedValueOnce({
        data: {
          data: [approvedRequest],
        },
      });

    patchMock.mockResolvedValue({});

    renderComponent();

    await screen.findByText("Maria Souza");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Reenviar convite",
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/api/instructor-registration-requests/2/resend-invitation"
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Novo convite enviado com sucesso!"
    );

    await waitFor(() => {
      expect(getMock).toHaveBeenCalledTimes(2);
    });
  });

  it("deve exibir erro quando o reenvio do convite falhar", async () => {
    patchMock.mockRejectedValue(new Error("Erro"));

    await renderWithRequests([approvedRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Reenviar convite",
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível reenviar o convite."
      );
    });

    expect(getErrorMessage).toHaveBeenCalledWith(
      expect.any(Error),
      "Não foi possível reenviar o convite."
    );

    expect(
      screen.getByRole("button", {
        name: "Reenviar convite",
      })
    ).toBeEnabled();
  });

  it("deve exibir o estado de processamento durante a aprovação", async () => {
    let resolvePatch!: (value: unknown) => void;

    patchMock.mockReturnValue(
      new Promise((resolve) => {
        resolvePatch = resolve;
      })
    );

    await renderWithRequests([pendingRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Aprovar e enviar convite",
      })
    );

    expect(
      screen.getByRole("button", {
        name: /Aprovar e enviar convite/,
      })
    ).toBeDisabled();

    expect(
      screen.getByRole("button", {
        name: /Rejeitar/,
      })
    ).toBeDisabled();

    await act(async () => {
      resolvePatch({});
    });

    await waitFor(() => {
      expect(getMock).toHaveBeenCalledTimes(2);
    });
  });

  it("deve exibir o estado de processamento durante o reenvio", async () => {
    let resolvePatch!: (value: unknown) => void;

    patchMock.mockReturnValue(
      new Promise((resolve) => {
        resolvePatch = resolve;
      })
    );

    await renderWithRequests([approvedRequest]);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Reenviar convite",
      })
    );

    expect(
      screen.getByRole("button", {
        name: /Reenviar convite/,
      })
    ).toBeDisabled();

    await act(async () => {
      resolvePatch({});
    });

    await waitFor(() => {
      expect(getMock).toHaveBeenCalledTimes(2);
    });
  });
});