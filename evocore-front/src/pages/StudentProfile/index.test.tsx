import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  act
} from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";

import StudentProfile from "./index";
import { api } from "../../services/api";
import { workoutCategoryLabels } from "../../constants/workout-categories";

const { editModalMock } = vi.hoisted(() => ({
    editModalMock: vi.fn(),
  }));

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("../../components/sidebar", () => ({
  default: () => <aside data-testid="sidebar">Sidebar</aside>,
}));

vi.mock("../../components/EditStudentModal", () => ({
  default: ({
    student,
    onClose,
    onSuccess,
  }: {
    student: { user?: { name?: string } };
    onClose: () => void;
    onSuccess: () => Promise<void>;
  }) => {
    editModalMock(student);

    return (
      <div data-testid="edit-student-modal">
        <span>{student.user?.name}</span>

        <button type="button" onClick={onClose}>
          Fechar edição
        </button>

        <button
          type="button"
          onClick={() => {
            void onSuccess();
          }}
        >
          Salvar edição
        </button>
      </div>
    );
  },
}));

vi.mock("recharts", () => ({
  CartesianGrid: () => <div data-testid="cartesian-grid" />,
  Line: ({ dataKey }: { dataKey: string }) => (
    <div data-testid={`chart-line-${dataKey}`} />
  ),
  LineChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="line-chart">{children}</div>
  ),
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="responsive-container">{children}</div>
  ),
 Tooltip: ({
  formatter,
}: {
  formatter?: (value: unknown) => [string, string];
}) => {
  formatter?.(78);
  formatter?.(null);
  formatter?.(undefined);
  formatter?.("");
  formatter?.("abc");

  return <div data-testid="chart-tooltip" />;
},
  XAxis: () => <div data-testid="chart-x-axis" />,
  YAxis: () => <div data-testid="chart-y-axis" />,
}));

const category = Object.keys(workoutCategoryLabels)[0] as keyof typeof workoutCategoryLabels;

const profile = {
  id: "student-1",
  name: "Eduardo Machado",
  phone: "(11) 99999-9999",
  address: "Rua das Flores, 123",
  birthDate: "1998-05-20T00:00:00.000Z",
  createdAt: "2025-01-15T10:00:00.000Z",
  active: true,

  user: {
    name: "Eduardo Machado",
    email: "eduardo@email.com",
    active: true,
  },

  assessments: [
    {
      id: "assessment-2",
      createdAt: "2026-06-15T10:00:00.000Z",
      weight: 78,
      height: 1.8,
      bmi: 24.07,
      bodyFatPercentage: 18,
      muscleMass: 38,
      observations: "Boa evolução.",
      instructor: {
        user: {
          name: "Carlos Instrutor",
        },
      },
      measurements: {
        chest: 100,
      },
      photos: {
        frontPhotoUrl: "https://example.com/front.jpg",
        leftSidePhotoUrl: "https://example.com/left.jpg",
        rightSidePhotoUrl: "https://example.com/right.jpg",
        backPhotoUrl: "https://example.com/back.jpg",
        notes: "Fotos da avaliação.",
      },
    },
    {
      id: "assessment-1",
      createdAt: "2026-01-10T10:00:00.000Z",
      weight: 82,
      height: 1.8,
      bmi: 25.31,
      bodyFatPercentage: 22,
      muscleMass: 35,
      instructor: {
        user: {
          name: "Ana Instrutora",
        },
      },
      photos: null,
    },
  ],

  workouts: [
    {
      id: "workout-1",
      name: "Treino de hipertrofia",
      category,
      notes: "Priorizar execução correta.",
      createdAt: "2026-06-20T10:00:00.000Z",
      instructor: {
        user: {
          name: "Carlos Instrutor",
        },
      },
      exercises: [
        {
          id: "exercise-1",
          exerciseName: "Supino reto",
          sets: 4,
          repetitions: 12,
          restSeconds: 60,
        },
        {
          id: "exercise-2",
          exerciseName: "Agachamento",
          sets: 3,
          repetitions: 10,
          restSeconds: 90,
        },
      ],
    },
  ],

  payments: [
    {
      id: "payment-1",
      amount: 149.9,
      dueDate: "2026-07-10T10:00:00.000Z",
      paidAt: "2026-07-09T10:00:00.000Z",
      status: "PAID",
      enrollment: {
        plan: {
          name: "Plano Premium",
        },
      },
    },
    {
      id: "payment-2",
      amount: 99.9,
      dueDate: "2026-08-10T10:00:00.000Z",
      paidAt: null,
      status: "PENDING",
      enrollment: null,
    },
    {
      id: "payment-3",
      amount: "valor-invalido",
      dueDate: "data-invalida",
      paidAt: null,
      status: "OVERDUE",
      enrollment: null,
    },
  ],

  enrollments: [
    {
      id: "enrollment-1",
      startDate: "2026-01-01T10:00:00.000Z",
      endDate: "2026-12-31T10:00:00.000Z",
      status: "ACTIVE",
      plan: {
        name: "Plano Premium",
        price: 149.9,
        durationMonths: 12,
      },
    },
    {
      id: "enrollment-2",
      startDate: "2025-01-01T10:00:00.000Z",
      endDate: "2025-12-31T10:00:00.000Z",
      status: "EXPIRED",
      plan: {
        name: "Plano Básico",
        price: 99.9,
        durationMonths: 12,
      },
    },
  ],
};

function mockProfile(data: unknown = profile) {
    vi.mocked(api.get).mockImplementation((url) => Promise.resolve({
      data: { data: String(url).startsWith("/attendance/student/") ? [] : data },
    } as never));
}

function renderComponent(id?: string) {
  return render(
    <MemoryRouter
      initialEntries={[id ? `/students/${id}` : "/students"]}
    >
      <Routes>
        <Route
          path="/students/:id"
          element={<StudentProfile />}
        />
        <Route
          path="/students"
          element={<div>Lista de alunos</div>}
        />
      </Routes>
    </MemoryRouter>
  );
}


function RemoveStudentIdButton() {
  const navigate = useNavigate();

  return (
    <button onClick={() => navigate("/students")}>
      Remover ID
    </button>
  );
}
describe("StudentProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockProfile();
  });

  it("deve renderizar a Sidebar e o link para voltar aos alunos", () => {
    renderComponent("student-1");

    expect(screen.getByTestId("sidebar")).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "← Voltar para alunos",
      })
    ).toHaveAttribute("href", "/students");
  });

  it("deve exibir o carregamento inicialmente", () => {
    vi.mocked(api.get).mockReturnValue(
      new Promise(() => {}) as never
    );

    renderComponent("student-1");

    expect(
      screen.getByRole("status", {
        name: "Carregando perfil do aluno",
      })
    ).toBeInTheDocument();
  });

  it("deve carregar os dados do aluno", async () => {
    renderComponent("student-1");

    expect(
      await screen.findByRole("heading", {
        name: "Eduardo Machado",
      })
    ).toBeInTheDocument();

    expect(api.get).toHaveBeenCalledWith("/students/student-1");
  });

  it("deve exibir os dados pessoais do aluno", async () => {
    renderComponent("student-1");

    await screen.findByRole("heading", {
      name: "Eduardo Machado",
    });

    expect(screen.getAllByText("eduardo@email.com")).toHaveLength(2);
    expect(screen.getByText("(11) 99999-9999")).toBeInTheDocument();
    expect(screen.getByText("Rua das Flores, 123")).toBeInTheDocument();

    expect(screen.getByText("Nome completo")).toBeInTheDocument();
    expect(screen.getByText("Telefone")).toBeInTheDocument();
    expect(screen.getByText("Endereço")).toBeInTheDocument();
    expect(screen.getByText("Data de nascimento")).toBeInTheDocument();
    expect(screen.getByText("Cadastro")).toBeInTheDocument();
  });

  it("deve exibir o status ativo do aluno", async () => {
    renderComponent("student-1");

    expect(await screen.findByText("ATIVO")).toBeInTheDocument();
  });

  it("deve exibir o status inativo do aluno", async () => {
    mockProfile({
      ...profile,
      active: false,
    });

    renderComponent("student-1");

    expect(await screen.findByText("INATIVO")).toBeInTheDocument();
  });

  it("deve utilizar valores padrão quando os dados do usuário estiverem ausentes", async () => {
    mockProfile({
      ...profile,
      user: undefined,
      phone: undefined,
      address: undefined,
      birthDate: null,
    });

    renderComponent("student-1");

    expect(
      await screen.findByRole("heading", {
        name: "Aluno",
      })
    ).toBeInTheDocument();

    expect(screen.getByText("ATIVO")).toBeInTheDocument();
  });

  it("deve exibir as seções de navegação do perfil", async () => {
    renderComponent("student-1");

    await screen.findByRole("heading", {
      name: "Eduardo Machado",
    });

    const navigation = screen.getByRole("navigation", {
      name: "Navegação do perfil do aluno",
    });

    expect(navigation).toBeInTheDocument();

    expect(screen.getByRole("link", { name: "Dados" })).toHaveAttribute(
      "href",
      "#dados"
    );

    expect(screen.getByRole("link", { name: "Avaliações" })).toHaveAttribute(
      "href",
      "#avaliacoes"
    );

    expect(screen.getByRole("link", { name: "Fotos" })).toHaveAttribute(
      "href",
      "#fotos"
    );

    expect(screen.getByRole("link", { name: "Pagamentos" })).toHaveAttribute(
      "href",
      "#pagamentos"
    );

    expect(screen.getByRole("link", { name: "Treinos" })).toHaveAttribute(
      "href",
      "#treinos"
    );

    expect(screen.getByRole("link", { name: "Gráficos" })).toHaveAttribute(
      "href",
      "#graficos"
    );
  });

  it("deve exibir matrículas cadastradas", async () => {
    renderComponent("student-1");

   expect(
  await screen.findAllByText("Plano Premium")
    ).toHaveLength(2);

    expect(screen.getByText("Plano Básico")).toBeInTheDocument();
    expect(screen.getByText("Ativa")).toBeInTheDocument();
    expect(screen.getByText("Expirada")).toBeInTheDocument();
    expect(screen.getAllByText(/R\$/)).toHaveLength(4);
  });

  it("deve exibir mensagem quando não houver matrículas", async () => {
    mockProfile({
      ...profile,
      enrollments: [],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("Nenhuma matrícula cadastrada.")
    ).toBeInTheDocument();
  });

  it("deve exibir as avaliações do aluno", async () => {
    renderComponent("student-1");

    await screen.findByText("Carlos Instrutor");

    expect(screen.getByText("Ana Instrutora")).toBeInTheDocument();
    expect(screen.getByText("78 kg")).toBeInTheDocument();
    expect(screen.getAllByText("1,8 m")).toHaveLength(2);
    expect(screen.getByText("24,07")).toBeInTheDocument();
    expect(screen.getByText("18 %")).toBeInTheDocument();
    expect(screen.getByText("38 kg")).toBeInTheDocument();
  });

  it("deve exibir valores padrão quando uma avaliação não possuir medidas", async () => {
    mockProfile({
      ...profile,
      assessments: [
        {
          id: "assessment-empty",
          createdAt: "2026-05-10T10:00:00.000Z",
        },
      ],
    });

    renderComponent("student-1");

    await screen.findByText("Nenhuma foto de evolução cadastrada.");

    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("deve exibir mensagem quando não houver avaliações", async () => {
    mockProfile({
      ...profile,
      assessments: [],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("Nenhuma avaliação cadastrada.")
    ).toBeInTheDocument();
  });

  it("deve exibir as quatro fotos de evolução", async () => {
    renderComponent("student-1");

    await screen.findByAltText("Foto Frente do aluno");

    expect(screen.getByAltText("Foto Lado esquerdo do aluno")).toHaveAttribute(
      "src",
      "https://example.com/left.jpg"
    );

    expect(screen.getByAltText("Foto Lado direito do aluno")).toBeInTheDocument();
    expect(screen.getByAltText("Foto Costas do aluno")).toBeInTheDocument();

    expect(screen.getAllByRole("img")).toHaveLength(4);
  });

  it("deve exibir mensagem quando não houver fotos", async () => {
    mockProfile({
      ...profile,
      assessments: [
        {
          ...profile.assessments[0],
          photos: null,
        },
      ],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("Nenhuma foto de evolução cadastrada.")
    ).toBeInTheDocument();
  });

  it("deve exibir os pagamentos do aluno", async () => {
    renderComponent("student-1");

    expect(
  await screen.findAllByText("Plano Premium")
).toHaveLength(2);

    expect(screen.getByText("Pago")).toBeInTheDocument();
    expect(screen.getByText("Pendente")).toBeInTheDocument();
    expect(screen.getByText("Atrasado")).toBeInTheDocument();

    expect(screen.getByText("R$ 149,90")).toBeInTheDocument();
    expect(screen.getByText("R$ 99,90")).toBeInTheDocument();
  });

  it("deve exibir valores padrão para pagamentos sem plano", async () => {
    renderComponent("student-1");

    await screen.findByText("Atrasado");

    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("deve exibir mensagem quando não houver pagamentos", async () => {
    mockProfile({
      ...profile,
      payments: [],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("Nenhum pagamento cadastrado.")
    ).toBeInTheDocument();
  });

  it("deve exibir os treinos do aluno", async () => {
    renderComponent("student-1");

    expect(
      await screen.findByText("Treino de hipertrofia")
    ).toBeInTheDocument();

    expect(screen.getByText("Priorizar execução correta.")).toBeInTheDocument();
    expect(screen.getByText("Supino reto")).toBeInTheDocument();
    expect(screen.getByText("Agachamento")).toBeInTheDocument();

    expect(
      screen.getByText(/4 séries × 12 repetições/)
    ).toBeInTheDocument();

    expect(
      screen.getByText(/60s de descanso/)
    ).toBeInTheDocument();
  });

  it("deve exibir o nome do instrutor do treino", async () => {
    renderComponent("student-1");

    expect(
      await screen.findByText("Instrutor: Carlos Instrutor")
    ).toBeInTheDocument();
  });

  it("deve exibir valores padrão quando o treino não possuir instrutor", async () => {
    mockProfile({
      ...profile,
      workouts: [
        {
          ...profile.workouts[0],
          instructor: undefined,
          notes: null,
          exercises: [],
        },
      ],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("Instrutor: —")
    ).toBeInTheDocument();

    expect(screen.queryByText("Priorizar execução correta.")).not.toBeInTheDocument();
    expect(screen.queryByText("Supino reto")).not.toBeInTheDocument();
  });

  it("deve exibir mensagem quando não houver treinos", async () => {
    mockProfile({
      ...profile,
      workouts: [],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("Nenhum treino cadastrado.")
    ).toBeInTheDocument();
  });

  it("deve exibir os três gráficos de evolução", async () => {
    renderComponent("student-1");

    await screen.findByText("Evolução do peso");

    expect(screen.getByText("Gordura corporal")).toBeInTheDocument();
    expect(screen.getAllByText("Massa muscular")).toHaveLength(2);

    expect(screen.getAllByTestId("line-chart")).toHaveLength(3);
    expect(screen.getByTestId("chart-line-weight")).toBeInTheDocument();
    expect(screen.getByTestId("chart-line-bodyFat")).toBeInTheDocument();
    expect(screen.getByTestId("chart-line-muscleMass")).toBeInTheDocument();
  });

  it("deve exibir mensagem nos gráficos quando não houver avaliações", async () => {
    mockProfile({
      ...profile,
      assessments: [],
    });

    renderComponent("student-1");

    await screen.findByText("Evolução do peso");

    expect(
      screen.getAllByText("Sem dados suficientes para exibir o gráfico.")
    ).toHaveLength(3);

    expect(screen.queryByTestId("line-chart")).not.toBeInTheDocument();
  });

  it("deve abrir o modal de edição", async () => {
    renderComponent("student-1");

    await screen.findByRole("heading", {
      name: "Eduardo Machado",
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Editar dados",
      })
    );

    expect(
      screen.getByTestId("edit-student-modal")
    ).toBeInTheDocument();

    expect(editModalMock).toHaveBeenCalled();
  });

  it("deve fechar o modal de edição", async () => {
    renderComponent("student-1");

    await screen.findByRole("heading", {
      name: "Eduardo Machado",
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Editar dados",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Fechar edição",
      })
    );

    expect(
      screen.queryByTestId("edit-student-modal")
    ).not.toBeInTheDocument();
  });

  it("deve recarregar o perfil após salvar a edição", async () => {
    renderComponent("student-1");

    await screen.findByRole("heading", {
      name: "Eduardo Machado",
    });

    expect(vi.mocked(api.get).mock.calls.filter(([url]) => url === "/students/student-1")).toHaveLength(1);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Editar dados",
      })
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Salvar edição",
      })
    );

    await waitFor(() => {
      expect(vi.mocked(api.get).mock.calls.filter(([url]) => url === "/students/student-1")).toHaveLength(2);
    });

    await waitFor(() => {
      expect(
        screen.queryByTestId("edit-student-modal")
      ).not.toBeInTheDocument();
    });

    expect(api.get).toHaveBeenLastCalledWith("/students/student-1");
  });

  it("deve exibir erro quando a API falhar ao carregar o perfil", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao carregar perfil")
    );

    renderComponent("student-1");

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao carregar perfil");
  });

  it("deve exibir mensagem padrão quando ocorrer um erro desconhecido", async () => {
    vi.mocked(api.get).mockRejectedValueOnce("erro inesperado");

    renderComponent("student-1");

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Não foi possível carregar o perfil do aluno."
    );
  });

  it("deve exibir erro quando o perfil não for encontrado", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: {
        data: null,
      },
    } as never);

    renderComponent("student-1");

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Perfil do aluno não encontrado.");
  });

  it("deve exibir erro quando o identificador do aluno estiver ausente", async () => {
  render(
    <MemoryRouter>
      <StudentProfile />
    </MemoryRouter>
  );

  expect(
    await screen.findByText("Identificador do aluno inválido.")
  ).toBeInTheDocument();

  expect(api.get).not.toHaveBeenCalled();
});

  it("deve exibir status desconhecido sem tradução", async () => {
    mockProfile({
      ...profile,
      payments: [
        {
          ...profile.payments[0],
          status: "CUSTOM_STATUS",
        },
      ],
      enrollments: [
        {
          ...profile.enrollments[0],
          status: "CUSTOM_ENROLLMENT",
        },
      ],
    });

    renderComponent("student-1");

    expect(
      await screen.findByText("CUSTOM_STATUS")
    ).toBeInTheDocument();

    expect(
      screen.getByText("CUSTOM_ENROLLMENT")
    ).toBeInTheDocument();
  });

  it("deve exibir o valor padrão para uma data inválida", async () => {
    mockProfile({
      ...profile,
      birthDate: "data-invalida",
      createdAt: "data-invalida",
      payments: [
        {
          ...profile.payments[0],
          dueDate: "data-invalida",
          paidAt: null,
        },
      ],
    });

    renderComponent("student-1");

    await screen.findByRole("heading", {
      name: "Eduardo Machado",
    });

    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("deve utilizar valores padrão quando o perfil não possuir nome ou e-mail", async () => {
    mockProfile({
      ...profile,
      user: {
        name: "",
        email: "",
      },
    });

    renderComponent("student-1");

    expect(
      await screen.findByRole("heading", {
        name: "Aluno",
      })
    ).toBeInTheDocument();
  });

  it("não deve atualizar o estado quando o componente for desmontado durante o carregamento", async () => {
  let resolveRequest!: (value: unknown) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((resolve) => {
      resolveRequest = resolve;
    }) as never
  );

  const { unmount } = renderComponent("student-1");

  expect(
    screen.getByRole("status", {
      name: "Carregando perfil do aluno",
    })
  ).toBeInTheDocument();

  unmount();

  await act(async () => {
    resolveRequest({
      data: {
        data: profile,
      },
    });

    await Promise.resolve();
  });

  expect(api.get).toHaveBeenCalledWith("/students/student-1");
});

it("não deve atualizar o estado de erro quando o componente for desmontado durante uma falha na requisição", async () => {
  let rejectRequest!: (reason: unknown) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((_, reject) => {
      rejectRequest = reject;
    }) as never
  );

  const { unmount } = renderComponent("student-1");

  expect(
    screen.getByRole("status", {
      name: "Carregando perfil do aluno",
    })
  ).toBeInTheDocument();

  unmount();

  await act(async () => {
    rejectRequest(new Error("Erro durante o carregamento"));

    await Promise.resolve();
  });

  expect(api.get).toHaveBeenCalledTimes(1);
});

it("deve exibir traço quando a métrica não for um número válido", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: {
        ...profile,
        assessments: [
          {
            ...profile.assessments[0],
            weight: "abc",
          },
        ],
      },
    },
  });

 renderComponent("student-1");

  await waitFor(() => {
  expect(screen.getAllByText("—").length).toBeGreaterThan(0);
});
});

it("deve exibir as fotos de evolução cadastradas", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: {
        ...profile,
        assessments: [
          {
            ...profile.assessments[0],
            photos: {
              frontPhotoUrl: "https://example.com/frente.jpg",
              leftSidePhotoUrl: "https://example.com/esquerda.jpg",
              rightSidePhotoUrl: null,
              backPhotoUrl: undefined,
            },
          },
        ],
      },
    },
  } as never);

  renderComponent("student-1");

  expect(
    await screen.findByAltText("Foto Frente do aluno")
  ).toHaveAttribute("src", "https://example.com/frente.jpg");

  expect(
    screen.getByAltText("Foto Lado esquerdo do aluno")
  ).toHaveAttribute("src", "https://example.com/esquerda.jpg");

  expect(
    screen.queryByAltText("Foto Lado direito do aluno")
  ).not.toBeInTheDocument();

  expect(
    screen.queryByAltText("Foto Costas do aluno")
  ).not.toBeInTheDocument();
});

it("deve exibir mensagem quando não houver fotos de evolução", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: {
        ...profile,
        assessments: [
          {
            ...profile.assessments[0],
            photos: null,
          },
        ],
      },
    },
  } as never);

  renderComponent("student-1");

  expect(
    await screen.findByText("Nenhuma foto de evolução cadastrada.")
  ).toBeInTheDocument();
});

it("não deve recarregar o perfil quando o ID estiver ausente", async () => {
  render(
    <MemoryRouter initialEntries={["/students/student-1"]}>
      <RemoveStudentIdButton />

      <Routes>
        <Route
          path="/students/:id?"
          element={<StudentProfile />}
        />
      </Routes>
    </MemoryRouter>
  );

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(screen.getByRole("button", {
    name: "Editar dados",
  }));

  fireEvent.click(screen.getByRole("button", {
    name: "Remover ID",
  }));

  await screen.findByText("Identificador do aluno inválido.");

  fireEvent.click(screen.getByRole("button", {
    name: "Salvar edição",
  }));

  await waitFor(() => {
    expect(
      screen.queryByTestId("edit-student-modal")
    ).not.toBeInTheDocument();
  });

  expect(vi.mocked(api.get).mock.calls.filter(([url]) => url === "/students/student-1")).toHaveLength(1);
});

it("não deve gerar QR Code quando a confirmação for cancelada", async () => {
  const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

  renderComponent("student-1");

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(
  screen.getAllByRole("button", {
    name: "Gerar QR Code",
  })[0]
);

  expect(confirmSpy).toHaveBeenCalledWith(
    "Gerar um novo QR Code? O código anterior deixará de funcionar."
  );

  expect(api.post).not.toHaveBeenCalled();

  confirmSpy.mockRestore();
})


it("deve gerar e exibir o QR Code após confirmação", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);

  vi.mocked(api.post).mockResolvedValueOnce({
    data: {
      data: {
        qrCode: "data:image/png;base64,ABC123",
      },
    },
  } as never);

  renderComponent("student-1");

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(
    screen.getAllByRole("button", {
      name: "Gerar QR Code",
    })[0]
  );

  await waitFor(() => {
    expect(api.post).toHaveBeenCalledWith(
      "/students/student-1/regenerate-qr"
    );
  });

  expect(
    await screen.findByAltText("QR Code de acesso do aluno")
  ).toHaveAttribute("src", "data:image/png;base64,ABC123");

  expect(
  screen.getByRole("button", {
    name: "Gerar novo QR Code",
  })
).toBeInTheDocument();
})

it("deve exibir erro quando a geração do QR Code falhar", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);

  vi.mocked(api.post).mockRejectedValueOnce(
    new Error("Falha ao gerar QR Code")
  );

  renderComponent("student-1");

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(
    screen.getAllByRole("button", {
      name: "Gerar QR Code",
    })[0]
  );

  expect(
    await screen.findByText("Falha ao gerar QR Code")
  ).toBeInTheDocument();

  expect(api.post).toHaveBeenCalledWith(
    "/students/student-1/regenerate-qr"
  );
});

it("deve exibir erro quando a API não retornar o QR Code", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);

  vi.mocked(api.post).mockResolvedValueOnce({
    data: {
      data: {},
    },
  } as never);

  renderComponent("student-1");

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(
    screen.getAllByRole("button", {
      name: "Gerar QR Code",
    })[0]
  );

  expect(
    await screen.findByText("Não foi possível obter o QR Code.")
  ).toBeInTheDocument();
});


it("deve exibir mensagem genérica para erros desconhecidos ao gerar QR Code", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);

  vi.mocked(api.post).mockRejectedValueOnce("erro desconhecido");

  renderComponent("student-1");

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(
    screen.getAllByRole("button", {
      name: "Gerar QR Code",
    })[0]
  );

  expect(
    await screen.findByText("Erro ao gerar QR Code.")
  ).toBeInTheDocument();
});


it("deve permitir baixar o QR Code gerado", async () => {
  vi.spyOn(window, "confirm").mockReturnValue(true);

  vi.mocked(api.post).mockResolvedValueOnce({
    data: {
      data: {
        qrCode: "data:image/png;base64,ABC123",
      },
    },
  } as never);

  const clickSpy = vi
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});

  renderComponent("student-1");

  await screen.findByRole("heading", {
    name: "Eduardo Machado",
  });

  fireEvent.click(
    screen.getAllByRole("button", {
      name: "Gerar QR Code",
    })[0]
  );

  await screen.findByAltText("QR Code de acesso do aluno");

  fireEvent.click(
    screen.getByRole("button", {
      name: "Baixar QR Code",
    })
  );

  expect(clickSpy).toHaveBeenCalled();

  clickSpy.mockRestore();
});
});
