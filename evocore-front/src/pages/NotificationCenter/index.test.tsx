import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  act
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import NotificationCenter from "./index";
import { api } from "../../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";


const { navigateMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("react-router-dom")>();

  return {
    ...actual,
    useNavigate: () => navigateMock,
  };
});

vi.mock("../../components/ManagementLayout", () => ({
  default: ({
    title,
    description,
    children,
  }: {
    title: string;
    description: string;
    children: React.ReactNode;
  }) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </div>
  ),
}));

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: vi.fn(
    (error: unknown, fallback: string) =>
      error instanceof Error ? error.message : fallback
  ),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

const notifications = [
  {
    id: "1",
    type: "ASSESSMENT_APPOINTMENT",
    title: "Avaliação agendada",
    message: "Você tem uma avaliação amanhã.",
    link: "/assessment-agenda",
    readAt: null,
    createdAt: "2026-12-08T10:00:00.000Z",
  },
  {
    id: "2",
    type: "PAYMENT_DUE",
    title: "Pagamento pendente",
    message: "Existe um pagamento aguardando confirmação.",
    link: null,
    readAt: null,
    createdAt: "2026-12-07T10:00:00.000Z",
  },
  {
    id: "3",
    type: "NEW_STUDENT",
    title: "Novo aluno",
    message: "Um novo aluno foi cadastrado.",
    link: "/students",
    readAt: "2026-12-06T10:00:00.000Z",
    createdAt: "2026-12-06T10:00:00.000Z",
  },
  {
    id: "4",
    type: "ASSESSMENT_COMPLETED",
    title: "Avaliação concluída",
    message: "A avaliação foi concluída com sucesso.",
    link: null,
    readAt: "2026-12-05T10:00:00.000Z",
    createdAt: "2026-12-05T10:00:00.000Z",
  },
];

function mockNotifications(
  data = notifications,
  unreadCount = 2
) {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      data: {
        notifications: data,
        unreadCount,
      },
    },
  } as never);
}

function renderComponent() {
  return render(
    <MemoryRouter>
      <NotificationCenter />
    </MemoryRouter>
  );
}

describe("NotificationCenter", () => {
  it("filtra notificações por categoria", async () => {
    renderComponent();
    await screen.findByText("Avaliação agendada");
    fireEvent.change(screen.getByLabelText("Categoria"), { target: { value: "PAYMENT_DUE" } });
    expect(screen.getByText("Pagamento pendente")).toBeInTheDocument();
    expect(screen.queryByText("Avaliação agendada")).not.toBeInTheDocument();
  });
  beforeEach(() => {
    vi.clearAllMocks();
    mockNotifications();
    vi.mocked(api.patch).mockResolvedValue({} as never);
  });

  it("deve renderizar o título e a descrição", async () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Centro de Notificações",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Acompanhe agenda, pagamentos e atividades recentes da academia."
      )
    ).toBeInTheDocument();

    await screen.findByText("Avaliação agendada");
  });

  it("deve exibir o estado de carregamento inicialmente", () => {
    vi.mocked(api.get).mockReturnValue(
      new Promise(() => {}) as never
    );

    renderComponent();

    expect(
      screen.getByRole("status", {
        name: "Carregando notificações",
      })
    ).toBeInTheDocument();
  });

  it("deve carregar e exibir as notificações", async () => {
    renderComponent();

    expect(
      await screen.findByText("Avaliação agendada")
    ).toBeInTheDocument();

    expect(screen.getByText("Pagamento pendente")).toBeInTheDocument();
    expect(screen.getByText("Novo aluno")).toBeInTheDocument();
    expect(screen.getByText("Avaliação concluída")).toBeInTheDocument();

    expect(api.get).toHaveBeenCalledWith("/notifications");
  });

  it("deve exibir a quantidade de notificações não lidas", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    expect(screen.getByText("Não lidas")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("deve exibir os rótulos dos tipos de notificação", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    expect(screen.getByText("Agenda", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Pagamento", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Aluno", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByText("Avaliação", { selector: "span" })).toBeInTheDocument();
  });

  it("deve identificar notificações não lidas", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    expect(screen.getAllByLabelText("Não lida")).toHaveLength(2);
  });

  it("deve exibir a data formatada das notificações", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    const dates = document.querySelectorAll("time");

    expect(dates).toHaveLength(4);
    expect(dates[0]).toHaveAttribute(
      "dateTime",
      "2026-12-08T10:00:00.000Z"
    );
  });

  it("deve exibir mensagem quando não houver notificações", async () => {
    mockNotifications([], 0);

    renderComponent();

    expect(
      await screen.findByText("Nenhuma notificação por enquanto")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Novos avisos aparecerão aqui.")
    ).toBeInTheDocument();
  });

  it("deve desabilitar o botão de marcar todas quando não houver notificações não lidas", async () => {
    mockNotifications([], 0);

    renderComponent();

    await screen.findByText("Nenhuma notificação por enquanto");

    expect(
      screen.getByRole("button", {
        name: "Marcar todas como lidas",
      })
    ).toBeDisabled();
  });

  it("deve filtrar somente as notificações não lidas", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Somente não lidas",
      })
    );

    expect(screen.getByText("Avaliação agendada")).toBeInTheDocument();
    expect(screen.getByText("Pagamento pendente")).toBeInTheDocument();

    expect(screen.queryByText("Novo aluno")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Avaliação concluída")
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: "Todas" })
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("deve voltar a exibir todas as notificações ao remover o filtro", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Somente não lidas",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Todas",
      })
    );

    expect(screen.getByText("Novo aluno")).toBeInTheDocument();
    expect(
      screen.getByText("Avaliação concluída")
    ).toBeInTheDocument();
  });

  it("deve exibir mensagem quando não houver notificações não lidas", async () => {
    mockNotifications(
      notifications.map((notification) => ({
        ...notification,
        readAt: "2026-12-08T10:00:00.000Z",
      })),
      0
    );

    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Somente não lidas",
      })
    );

    expect(screen.getByText("Tudo em dia")).toBeInTheDocument();

    expect(
      screen.getByText("Você já leu todas as notificações.")
    ).toBeInTheDocument();
  });

  it("deve marcar uma notificação individual como lida", async () => {
    renderComponent();

    await screen.findByText("Pagamento pendente");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar lida",
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/notifications/2/read"
      );
    });

    await waitFor(() => {
      expect(screen.getAllByLabelText("Não lida")).toHaveLength(1);
    });

    expect(screen.queryByRole("button", {
      name: "Marcar lida",
    })).not.toBeInTheDocument();
  });

  it("não deve atualizar novamente uma notificação já lida", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    const readNotification = screen.getByText("Novo aluno");

    expect(readNotification).toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Marcar lida",
      })
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar lida",
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledTimes(1);
    });
  });

  it("deve exibir erro ao falhar na atualização individual", async () => {
    vi.mocked(api.patch).mockRejectedValueOnce(
      new Error("Falha ao atualizar notificação")
    );

    renderComponent();

    await screen.findByText("Pagamento pendente");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar lida",
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Falha ao atualizar notificação"
      );
    });

    expect(getErrorMessage).toHaveBeenCalled();
  });

  it("deve marcar uma notificação como lida antes de navegar", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(screen.getByText("Avaliação agendada"));

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/notifications/1/read"
      );
    });

    await waitFor(() => {
      expect(navigateMock).toHaveBeenCalledWith(
        "/assessment-agenda"
      );
    });
  });

  it("deve navegar diretamente quando a notificação já estiver lida", async () => {
    renderComponent();

    await screen.findByText("Novo aluno");

    fireEvent.click(screen.getByText("Novo aluno"));

    expect(navigateMock).toHaveBeenCalledWith("/students");
    expect(api.patch).not.toHaveBeenCalled();
  });

  it("não deve navegar quando falhar ao marcar a notificação como lida", async () => {
    vi.mocked(api.patch).mockRejectedValueOnce(
      new Error("Não foi possível marcar como lida")
    );

    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(screen.getByText("Avaliação agendada"));

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível marcar como lida"
      );
    });

    expect(navigateMock).not.toHaveBeenCalled();
  });

  it("deve marcar todas as notificações como lidas", async () => {
    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar todas como lidas",
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/notifications/read-all"
      );
    });

    await waitFor(() => {
      expect(screen.queryAllByLabelText("Não lida")).toHaveLength(0);
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Notificações marcadas como lidas."
    );

    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("deve exibir erro quando falhar ao marcar todas como lidas", async () => {
    vi.mocked(api.patch).mockRejectedValueOnce(
      new Error("Falha ao atualizar todas")
    );

    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar todas como lidas",
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Falha ao atualizar todas"
      );
    });

    expect(showSuccess).not.toHaveBeenCalled();
  });

  it("deve exibir erro quando a API falhar ao carregar notificações", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao carregar notificações")
    );

    renderComponent();

    expect(
      await screen.findByText("Erro ao carregar notificações")
    ).toBeInTheDocument();

    expect(showError).toHaveBeenCalledWith(
      "Erro ao carregar notificações"
    );

    expect(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    ).toBeInTheDocument();
  });

  it("deve utilizar a mensagem padrão quando o erro não for uma instância de Error", async () => {
    vi.mocked(api.get).mockRejectedValueOnce("erro inesperado");

    renderComponent();

    await waitFor(() => {
      expect(getErrorMessage).toHaveBeenCalledWith(
        "erro inesperado",
        "Não foi possível carregar as notificações."
      );
    });
  });

  it("deve exibir erro quando a resposta da API for inválida", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: {
          notifications: "inválido",
          unreadCount: 2,
        },
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText(
        "Resposta inválida ao carregar notificações."
      )
    ).toBeInTheDocument();
  });

  it("deve exibir erro quando unreadCount não for numérico", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: {
          notifications: notifications,
          unreadCount: "2",
        },
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText(
        "Resposta inválida ao carregar notificações."
      )
    ).toBeInTheDocument();
  });

  it("deve tentar carregar novamente após uma falha", async () => {
    vi.mocked(api.get)
      .mockRejectedValueOnce(new Error("Erro temporário"))
      .mockResolvedValueOnce({
        data: {
          data: {
            notifications,
            unreadCount: 2,
          },
        },
      } as never);

    renderComponent();

    expect(
      await screen.findByText("Erro temporário")
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    );

    expect(
      await screen.findByText("Avaliação agendada")
    ).toBeInTheDocument();

    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it("deve exibir novo erro quando a tentativa de recarregar falhar", async () => {
    vi.mocked(api.get)
      .mockRejectedValueOnce(new Error("Erro inicial"))
      .mockRejectedValueOnce(new Error("Erro na nova tentativa"));

    renderComponent();

    await screen.findByText("Erro inicial");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    );

    expect(
      await screen.findByText("Erro na nova tentativa")
    ).toBeInTheDocument();

    expect(showError).toHaveBeenCalledWith(
      "Erro na nova tentativa"
    );
  });

  it("deve exibir data indisponível quando a data for inválida", async () => {
    mockNotifications(
      [
        {
          ...notifications[0],
          createdAt: "data-invalida",
        },
      ],
      1
    );

    renderComponent();

    expect(
      await screen.findByText("Avaliação agendada")
    ).toBeInTheDocument();

    expect(screen.getByText("Data indisponível")).toBeInTheDocument();
  });

  it("deve exibir mensagem padrão quando o erro de atualização não for uma instância de Error", async () => {
    vi.mocked(api.patch).mockRejectedValueOnce("erro inesperado");

    renderComponent();

    await screen.findByText("Pagamento pendente");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar lida",
      })
    );

    await waitFor(() => {
      expect(getErrorMessage).toHaveBeenCalledWith(
        "erro inesperado",
        "Não foi possível atualizar a notificação."
      );
    });
  });

  it("deve exibir mensagem padrão quando falhar ao marcar todas como lidas", async () => {
    vi.mocked(api.patch).mockRejectedValueOnce("erro inesperado");

    renderComponent();

    await screen.findByText("Avaliação agendada");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Marcar todas como lidas",
      })
    );

    await waitFor(() => {
      expect(getErrorMessage).toHaveBeenCalledWith(
        "erro inesperado",
        "Não foi possível atualizar as notificações."
      );
    });
  });

  it("não deve atualizar o estado quando o componente for desmontado durante o carregamento", async () => {
  let resolveRequest!: (value: unknown) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((resolve) => {
      resolveRequest = resolve;
    }) as never
  );

  const { unmount } = renderComponent();

  unmount();

  await act(async () => {
    resolveRequest({
      data: {
        data: {
          notifications,
          unreadCount: 2,
        },
      },
    });
  });

  expect(api.get).toHaveBeenCalledWith("/notifications");
});

it("não deve atualizar o estado quando ocorrer um erro após a desmontagem", async () => {
  let rejectRequest!: (error: unknown) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((_, reject) => {
      rejectRequest = reject;
    }) as never
  );

  const { unmount } = renderComponent();

  unmount();

  await act(async () => {
    rejectRequest(new Error("Erro após desmontagem"));
  });

  expect(showError).not.toHaveBeenCalled();
});
});
