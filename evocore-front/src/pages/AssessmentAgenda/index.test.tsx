import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, act } from "@testing-library/react";

import AssessmentAgenda from "./index";
import { api } from "../../services/api";
import { useStudents } from "../../hooks/useStudents";
import { useInstructors } from "../../hooks/useInstructors";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: vi.fn(),
}));

vi.mock("../../hooks/useInstructors", () => ({
  useInstructors: vi.fn(),
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("../../components/ManagementLayout", () => ({
  default: ({
    children,
    title,
    description,
  }: {
    children: React.ReactNode;
    title: string;
    description: string;
  }) => (
    <div>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </div>
  ),
}));

const students = [
  {
    id: "student-1",
    active: true,
    user: {
      name: "Eduardo Machado",
      email: "eduardo@email.com",
    },
  },
  {
    id: "student-2",
    active: false,
    user: {
      name: "Aluno Inativo",
      email: "inativo@email.com",
    },
  },
  {
    id: "student-3",
    active: true,
    user: {
      email: "aluno@email.com",
    },
  },
];

const instructors = [
  {
    id: "instructor-1",
    user: {
      name: "Carlos Instrutor",
    },
  },
  {
    id: "instructor-2",
    user: {
      name: "Ana Instrutora",
    },
  },
];

function createAppointment(
  overrides: Record<string, unknown> = {}
) {
  return {
    id: "appointment-1",
    scheduledAt: new Date(2026, 11, 8, 14, 30).toISOString(),
    durationMinutes: 60,
    notes: "Avaliação física inicial",
    status: "SCHEDULED" as const,
    student: {
      id: "student-1",
      user: {
        name: "Eduardo Machado",
      },
    },
    instructor: {
      id: "instructor-1",
      user: {
        name: "Carlos Instrutor",
      },
    },
    ...overrides,
  };
}

function configureHooks(options?: {
  students?: typeof students;
  instructors?: typeof instructors;
  studentsLoading?: boolean;
  instructorsLoading?: boolean;
  studentsError?: string | null;
  instructorsError?: string | null;
}) {
  vi.mocked(useStudents).mockReturnValue({
    students: options?.students ?? students,
    loading: options?.studentsLoading ?? false,
    error: options?.studentsError ?? null,
  } as never);

  vi.mocked(useInstructors).mockReturnValue({
    instructors: options?.instructors ?? instructors,
    loading: options?.instructorsLoading ?? false,
    error: options?.instructorsError ?? null,
  } as never);
}

function renderComponent() {
  return render(<AssessmentAgenda />);
}

function getFutureDateTime() {
  const date = new Date();
  date.setDate(date.getDate() + 2);
  date.setHours(14, 30, 0, 0);

  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  );

  return localDate.toISOString().slice(0, 16);
}

async function waitForAppointments() {
  await waitFor(() => {
    expect(api.get).toHaveBeenCalled();
  });
}

describe("AssessmentAgenda", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      shouldAdvanceTime: true,
    });

    vi.setSystemTime(new Date(2026, 11, 8, 12, 0, 0));

    configureHooks();

    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [],
      },
    } as never);

    vi.mocked(api.post).mockResolvedValue({
      data: {
        data: {},
      },
    } as never);

    vi.mocked(api.patch).mockResolvedValue({
      data: {
        data: {},
      },
    } as never);

    vi.mocked(getErrorMessage).mockImplementation(
      (_error, fallback) => fallback as string
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it("deve renderizar o layout da página", async () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Agenda de Avaliações",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Agende avaliações físicas e acompanhe os compromissos por mês."
      )
    ).toBeInTheDocument();

    await waitForAppointments();
  });

  it("deve renderizar o calendário e os dias da semana", async () => {
    renderComponent();

    expect(screen.getByText("Seg")).toBeInTheDocument();
    expect(screen.getByText("Ter")).toBeInTheDocument();
    expect(screen.getByText("Qua")).toBeInTheDocument();
    expect(screen.getByText("Qui")).toBeInTheDocument();
    expect(screen.getByText("Sex")).toBeInTheDocument();
    expect(screen.getByText("Sáb")).toBeInTheDocument();
    expect(screen.getByText("Dom")).toBeInTheDocument();

    await waitForAppointments();
  });

  it("deve renderizar o formulário de agendamento", async () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Agendar avaliação",
      })
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Aluno")).toBeInTheDocument();
    expect(screen.getByLabelText("Instrutor")).toBeInTheDocument();
    expect(screen.getByLabelText("Data e horário")).toBeInTheDocument();
    expect(screen.getByLabelText("Duração")).toBeInTheDocument();
    expect(screen.getByLabelText("Observações")).toBeInTheDocument();

    await waitForAppointments();
  });

  it("deve carregar os compromissos do mês atual", async () => {
    renderComponent();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/assessment-appointments",
        {
          params: {
            from: new Date(2026, 11, 1).toISOString(),
            to: new Date(2027, 0, 1).toISOString(),
          },
        }
      );
    });
  });

  it("deve exibir a quantidade de compromissos do mês", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
          createAppointment({
            id: "appointment-2",
          }),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("2 compromissos no mês")
    ).toBeInTheDocument();
  });

  it("deve exibir o estado vazio quando não houver compromissos", async () => {
    renderComponent();

    expect(
      await screen.findByText(
        "Nenhuma avaliação agendada para este dia."
      )
    ).toBeInTheDocument();
  });

  it("deve exibir a mensagem de carregamento", () => {
    vi.mocked(api.get).mockReturnValue(
      new Promise(() => {}) as never
    );

    renderComponent();

    expect(
      screen.getByText("Carregando compromissos...")
    ).toBeInTheDocument();
  });

  it("deve exibir os compromissos da data selecionada", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [createAppointment()],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("Eduardo Machado")
    ).toBeInTheDocument();

    expect(screen.getByText("Carlos Instrutor")).toBeInTheDocument();
    expect(screen.getByText("Avaliação física inicial")).toBeInTheDocument();
    expect(screen.getByText("14:30 · 60 min")).toBeInTheDocument();
    expect(screen.getByText("Agendada")).toBeInTheDocument();
  });

  it("deve exibir o status de avaliação concluída", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment({
            status: "COMPLETED",
          }),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("Concluída")
    ).toBeInTheDocument();
  });

  it("deve exibir o status de avaliação cancelada", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment({
            status: "CANCELLED",
          }),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("Cancelada")
    ).toBeInTheDocument();
  });

  it("deve exibir somente os botões de ação para avaliações agendadas", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByRole("button", {
        name: /Concluir/,
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: /Cancelar/,
      })
    ).toBeInTheDocument();
  });

  it("não deve exibir botões de ação para avaliações concluídas", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment({
            status: "COMPLETED",
          }),
        ],
      },
    } as never);

    renderComponent();

    await screen.findByText("Concluída");

    expect(
      screen.queryByRole("button", {
        name: /Concluir/,
      })
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: /Cancelar/,
      })
    ).not.toBeInTheDocument();
  });

  it("deve selecionar automaticamente o primeiro aluno ativo", async () => {
    renderComponent();

    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");

    await waitForAppointments();
  });

  it("deve exibir somente alunos ativos", async () => {
    renderComponent();

    const select = screen.getByLabelText("Aluno");

    expect(select).toContainHTML("Eduardo Machado");
    expect(select).toContainHTML("aluno@email.com");
    expect(select).not.toContainHTML("Aluno Inativo");

    await waitForAppointments();
  });

  it("deve utilizar o email quando o nome do aluno não estiver disponível", async () => {
    renderComponent();

    expect(
      screen.getByRole("option", {
        name: "aluno@email.com",
      })
    ).toBeInTheDocument();

    await waitForAppointments();
  });

  it("deve exibir os instrutores disponíveis", async () => {
    renderComponent();

    expect(
      screen.getByRole("option", {
        name: "Carlos Instrutor",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option", {
        name: "Ana Instrutora",
      })
    ).toBeInTheDocument();

    await waitForAppointments();
  });

  it("deve utilizar o identificador quando o nome do instrutor não estiver disponível", async () => {
    configureHooks({
      instructors: [
        {
          id: "instructor-3",
          user: {},
        },
      ] as never,
    });

    renderComponent();

    expect(
      screen.getByRole("option", {
        name: "instructor-3",
      })
    ).toBeInTheDocument();

    await waitForAppointments();
  });

  it("deve desabilitar o seletor de alunos durante o carregamento", async () => {
    configureHooks({
      studentsLoading: true,
    });

    renderComponent();

    expect(screen.getByLabelText("Aluno")).toBeDisabled();

    await waitForAppointments();
  });

  it("deve desabilitar o seletor de instrutores durante o carregamento", async () => {
    configureHooks({
      instructorsLoading: true,
    });

    renderComponent();

    expect(screen.getByLabelText("Instrutor")).toBeDisabled();

    await waitForAppointments();
  });

  it("deve exibir erro retornado pelo hook de alunos", async () => {
    configureHooks({
      studentsError: "Erro ao carregar alunos.",
    });

    renderComponent();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Erro ao carregar alunos.");

    await waitForAppointments();
  });

  it("deve exibir erro retornado pelo hook de instrutores", async () => {
    configureHooks({
      instructorsError: "Erro ao carregar instrutores.",
    });

    renderComponent();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Erro ao carregar instrutores.");

    await waitForAppointments();
  });

  it("deve priorizar o erro de alunos quando os dois hooks falharem", async () => {
    configureHooks({
      studentsError: "Erro dos alunos.",
      instructorsError: "Erro dos instrutores.",
    });

    renderComponent();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Erro dos alunos.");

    await waitForAppointments();
  });

  it("deve exibir o estado vazio quando não houver alunos ativos", async () => {
    configureHooks({
      students: [
        {
          id: "student-2",
          active: false,
          user: {
            name: "Aluno Inativo",
          },
        },
      ] as never,
    });

    renderComponent();

    expect(screen.getByLabelText("Aluno")).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    ).toBeDisabled();

    await waitForAppointments();
  });

  it("deve desabilitar o botão quando não houver instrutores", async () => {
    configureHooks({
      instructors: [],
    });

    renderComponent();

    expect(screen.getByLabelText("Instrutor")).toBeDisabled();

    expect(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    ).toBeDisabled();

    await waitForAppointments();
  });

  it("deve permitir selecionar outro aluno", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Aluno"), {
      target: {
        value: "student-3",
      },
    });

    expect(screen.getByLabelText("Aluno")).toHaveValue("student-3");

    await waitForAppointments();
  });

  it("deve permitir selecionar outro instrutor", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-2",
      },
    });

    expect(screen.getByLabelText("Instrutor")).toHaveValue("instructor-2");

    await waitForAppointments();
  });

  it("deve permitir alterar a duração da avaliação", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Duração"), {
      target: {
        value: "90",
      },
    });

    expect(screen.getByLabelText("Duração")).toHaveValue("90");

    await waitForAppointments();
  });

  it("deve permitir preencher as observações", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Observações"), {
      target: {
        value: "Avaliação inicial do aluno.",
      },
    });

    expect(screen.getByLabelText("Observações")).toHaveValue(
      "Avaliação inicial do aluno."
    );

    await waitForAppointments();
  });

  it("deve agendar uma avaliação com sucesso", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: getFutureDateTime(),
      },
    });

    fireEvent.change(screen.getByLabelText("Duração"), {
      target: {
        value: "90",
      },
    });

    fireEvent.change(screen.getByLabelText("Observações"), {
      target: {
        value: "  Avaliação inicial  ",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/assessment-appointments",
        expect.objectContaining({
          studentId: "student-1",
          instructorId: "instructor-1",
          durationMinutes: 90,
          notes: "Avaliação inicial",
        })
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Avaliação agendada com sucesso."
    );
  });

  it("deve enviar a data do agendamento no formato ISO", async () => {
    renderComponent();

    const futureDate = getFutureDateTime();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: futureDate,
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/assessment-appointments",
        expect.objectContaining({
          scheduledAt: new Date(futureDate).toISOString(),
        })
      );
    });
  });

  it("deve enviar observações como undefined quando estiverem vazias", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: getFutureDateTime(),
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/assessment-appointments",
        expect.objectContaining({
          notes: undefined,
        })
      );
    });
  });

  it("deve exibir erro quando o agendamento falhar", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(
      new Error("Erro na API")
    );

    renderComponent();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: getFutureDateTime(),
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível agendar a avaliação."
      );
    });
  });

  it("deve exibir mensagem de erro personalizada quando o agendamento falhar", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(
      new Error("Erro personalizado")
    );

    vi.mocked(getErrorMessage).mockReturnValueOnce(
      "Não foi possível salvar."
    );

    renderComponent();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: getFutureDateTime(),
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    expect(
      await screen.findByText("Não foi possível salvar.")
    ).toBeInTheDocument();

    expect(showError).toHaveBeenCalledWith(
      "Não foi possível salvar."
    );
  });

  it("deve limpar as observações após agendar com sucesso", async () => {
    renderComponent();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: getFutureDateTime(),
      },
    });

    fireEvent.change(screen.getByLabelText("Observações"), {
      target: {
        value: "Observação de teste",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    await waitFor(() => {
      expect(showSuccess).toHaveBeenCalled();
    });

    expect(screen.getByLabelText("Observações")).toHaveValue("");
  });

  it("deve exibir estado de salvamento durante o agendamento", async () => {
    let resolvePost!: (value: unknown) => void;

    vi.mocked(api.post).mockReturnValueOnce(
      new Promise((resolve) => {
        resolvePost = resolve;
      }) as never
    );

    renderComponent();

    fireEvent.change(screen.getByLabelText("Data e horário"), {
      target: {
        value: getFutureDateTime(),
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: /Confirmar agendamento/,
      })
    );

    expect(
      await screen.findByRole("button", {
        name: /Agendando/,
      })
    ).toBeDisabled();

    resolvePost({
      data: {
        data: {},
      },
    });

    await waitFor(() => {
      expect(showSuccess).toHaveBeenCalled();
    });
  });

  it("deve exibir erro quando a data selecionada for inválida", async () => {
    renderComponent();

    const dateInput = screen.getByLabelText("Data e horário");

    fireEvent.change(dateInput, {
      target: {
        value: "",
      },
    });

    fireEvent.submit(dateInput.closest("form")!);

    expect(showError).toHaveBeenCalledWith(
      "Escolha uma data futura para a avaliação."
    );

    expect(api.post).not.toHaveBeenCalled();
  });

  it("deve rejeitar uma data passada", async () => {
  renderComponent();

  fireEvent.change(screen.getByLabelText("Data e horário"), {
    target: {
      value: "2026-12-07T10:00",
    },
  });

  const form = screen
    .getByRole("button", {
      name: /Confirmar agendamento/,
    })
    .closest("form")!;

  fireEvent.submit(form);

  expect(showError).toHaveBeenCalledWith(
    "Escolha uma data futura para a avaliação."
  );

  expect(api.post).not.toHaveBeenCalled();
});

  it("deve navegar para o mês anterior", async () => {
    renderComponent();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Mês anterior",
      })
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith(
        "/assessment-appointments",
        {
          params: {
            from: new Date(2026, 10, 1).toISOString(),
            to: new Date(2026, 11, 1).toISOString(),
          },
        }
      );
    });

    expect(
      screen.getByText("novembro de 2026")
    ).toBeInTheDocument();
  });

  it("deve navegar para o próximo mês", async () => {
    renderComponent();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Próximo mês",
      })
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenLastCalledWith(
        "/assessment-appointments",
        {
          params: {
            from: new Date(2027, 0, 1).toISOString(),
            to: new Date(2027, 1, 1).toISOString(),
          },
        }
      );
    });

    expect(
      screen.getByText("janeiro de 2027")
    ).toBeInTheDocument();
  });

  it("deve retornar ao mês atual ao clicar em Hoje", async () => {
    renderComponent();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Próximo mês",
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText("janeiro de 2027")
      ).toBeInTheDocument();
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Hoje",
      })
    );

    await waitFor(() => {
      expect(
        screen.getByText("dezembro de 2026")
      ).toBeInTheDocument();
    });
  });

  it("deve selecionar outro dia no calendário", async () => {
    renderComponent();

    const dayButton = screen.getByRole("button", {
      name: "15",
    });

    fireEvent.click(dayButton);

    expect(dayButton).toHaveAttribute("aria-pressed", "true");

    await waitForAppointments();
  });

  it("deve exibir a quantidade de avaliações no dia correspondente", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
          createAppointment({
            id: "appointment-2",
          }),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("2 avaliações")
    ).toBeInTheDocument();
  });

  it("deve exibir uma avaliação no calendário quando houver apenas um compromisso", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("1 avaliação")
    ).toBeInTheDocument();
  });

  it("deve exibir erro quando a API retornar dados inválidos", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: null,
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText(
        "Não foi possível carregar a agenda."
      )
    ).toBeInTheDocument();

    expect(showError).toHaveBeenCalledWith(
      "Não foi possível carregar a agenda."
    );
  });

  it("deve exibir erro quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro na API")
    );

    renderComponent();

    expect(
      await screen.findByText(
        "Não foi possível carregar a agenda."
      )
    ).toBeInTheDocument();
  });

  it("deve exibir mensagem personalizada quando ocorrer erro ao carregar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro na API")
    );

    vi.mocked(getErrorMessage).mockReturnValueOnce(
      "Falha ao consultar os compromissos."
    );

    renderComponent();

    expect(
      await screen.findByText(
        "Falha ao consultar os compromissos."
      )
    ).toBeInTheDocument();
  });

  it("deve permitir tentar novamente após erro no carregamento", async () => {
    vi.mocked(api.get)
      .mockRejectedValueOnce(new Error("Erro"))
      .mockResolvedValueOnce({
        data: {
          data: [],
        },
      } as never);

    renderComponent();

    expect(
      await screen.findByText(
        "Não foi possível carregar a agenda."
      )
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });

    expect(
      await screen.findByText(
        "Nenhuma avaliação agendada para este dia."
      )
    ).toBeInTheDocument();
  });

  it("deve concluir um agendamento", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    renderComponent();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Concluir/,
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/assessment-appointments/appointment-1/status",
        {
          status: "COMPLETED",
        }
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Agendamento concluído."
    );
  });

  it("deve cancelar um agendamento", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    renderComponent();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Cancelar/,
      })
    );

    await waitFor(() => {
      expect(api.patch).toHaveBeenCalledWith(
        "/assessment-appointments/appointment-1/status",
        {
          status: "CANCELLED",
        }
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Agendamento cancelado."
    );
  });

  it("deve recarregar os compromissos após atualizar o status", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    renderComponent();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Concluir/,
      })
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it("deve exibir erro quando não conseguir atualizar o status", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    vi.mocked(api.patch).mockRejectedValueOnce(
      new Error("Erro na API")
    );

    renderComponent();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Concluir/,
      })
    );

       await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível atualizar o agendamento."
      );
    });
  });

  it("deve exibir a duração e o horário do compromisso", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment(),
        ],
      },
    } as never);

    vi.mocked(api.patch).mockRejectedValueOnce(
      new Error("Erro na API")
    );

    vi.mocked(getErrorMessage).mockReturnValueOnce(
      "Não foi possível atualizar."
    );

    renderComponent();

    fireEvent.click(
      await screen.findByRole("button", {
        name: /Cancelar/,
      })
    );

    await waitFor(() => {
      expect(showError).toHaveBeenCalledWith(
        "Não foi possível atualizar."
      );
    });
  });

  it("deve exibir a duração e o horário do compromisso", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment({
            durationMinutes: 45,
            scheduledAt: new Date(2026, 11, 8, 16, 15).toISOString(),
          }),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("16:15 · 45 min")
    ).toBeInTheDocument();
  });

  it("deve exibir compromissos sem observações", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [
          createAppointment({
            notes: null,
          }),
        ],
      },
    } as never);

    renderComponent();

    expect(
      await screen.findByText("Eduardo Machado")
    ).toBeInTheDocument();

    expect(
      screen.queryByText("Avaliação física inicial")
    ).not.toBeInTheDocument();
  });

  it("deve exibir erro quando a tentativa de recarregar a agenda falhar", async () => {
  vi.mocked(api.get)
    .mockRejectedValueOnce(new Error("Erro inicial"))
    .mockRejectedValueOnce(new Error("Erro na segunda tentativa"));

  renderComponent();

  expect(
    await screen.findByText(
      "Não foi possível carregar a agenda."
    )
  ).toBeInTheDocument();

  fireEvent.click(
    screen.getByRole("button", {
      name: "Tentar novamente",
    })
  );

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  expect(
    await screen.findByText(
      "Não foi possível carregar a agenda."
    )
  ).toBeInTheDocument();

  expect(showError).toHaveBeenCalledTimes(2);
});

it("deve impedir o agendamento quando não houver alunos disponíveis", async () => {
  configureHooks({
    students: [],
  });

  renderComponent();

  const form = screen
    .getByRole("heading", {
      name: "Agendar avaliação",
    })
    .closest("form")!;

  fireEvent.submit(form);

  expect(showError).toHaveBeenCalledWith(
    "Selecione um aluno e um instrutor."
  );

  expect(api.post).not.toHaveBeenCalled();

  await waitForAppointments();
});

it("deve impedir o agendamento quando não houver instrutores disponíveis", async () => {
  configureHooks({
    instructors: [],
  });

  renderComponent();

  const form = screen
    .getByRole("heading", {
      name: "Agendar avaliação",
    })
    .closest("form")!;

  fireEvent.submit(form);

  expect(showError).toHaveBeenCalledWith(
    "Selecione um aluno e um instrutor."
  );

  expect(api.post).not.toHaveBeenCalled();

  await waitForAppointments();
});

it("deve exibir erro quando a resposta da API não possuir a propriedade data", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({} as never);

  renderComponent();

  expect(
    await screen.findByText(
      "Não foi possível carregar a agenda."
    )
  ).toBeInTheDocument();

  expect(showError).toHaveBeenCalledWith(
    "Não foi possível carregar a agenda."
  );
});

it("deve exibir erro quando response.data for null", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: null,
  } as never);

  renderComponent();

  expect(
    await screen.findByText(
      "Não foi possível carregar a agenda."
    )
  ).toBeInTheDocument();

  expect(showError).toHaveBeenCalledWith(
    "Não foi possível carregar a agenda."
  );
});

it("deve ignorar erro da API quando o componente for desmontado", async () => {
  let rejectGet!: (error: Error) => void;

  vi.mocked(api.get).mockReturnValueOnce(
    new Promise((_, reject) => {
      rejectGet = reject;
    }) as never
  );

  const { unmount } = renderComponent();

  await waitForAppointments();

  unmount();

  await act(async () => {
    rejectGet(new Error("Erro após desmontagem"));
    await Promise.resolve();
  });

  expect(showError).not.toHaveBeenCalled();
});
});