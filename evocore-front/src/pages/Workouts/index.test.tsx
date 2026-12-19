import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from "@testing-library/react";

import Workouts from "./index";
import { api } from "../../services/api";
import { useStudents } from "../../hooks/useStudents";
import { useInstructors } from "../../hooks/useInstructors";
import {
  workoutCategoryLabels,
} from "../../constants/workout-categories";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: vi.fn(),
}));

vi.mock("../../hooks/useInstructors", () => ({
  useInstructors: vi.fn(),
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: vi.fn(
    (_error, fallback) => fallback
  ),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("../../components/WorkoutSessions", () => ({
  default: () => null,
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
    <main>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </main>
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
  {
    id: "student-4",
    active: true,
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
    user: {},
  },
];

const workouts = [
  {
    id: "workout-1",
    name: "Treino de hipertrofia",
    category: "STRENGTH",
    notes: "Priorizar execução correta.",
    createdAt: "2026-06-20T10:00:00.000Z",
    studentId: "student-1",
    instructorId: "instructor-1",
    student: {
      user: {
        name: "Eduardo Machado",
      },
    },
    instructor: {
      user: {
        name: "Carlos Instrutor",
      },
    },
  },
  {
    id: "workout-2",
    name: "Treino de resistência",
    category: "RUNNING",
    studentId: "student-2",
    instructorId: "instructor-2",
  },
];

function configureHooks({
  studentList = students,
  instructorList = instructors,
  studentsLoading = false,
  instructorsLoading = false,
  studentsError = "",
  instructorsError = "",
}: {
  studentList?: typeof students;
  instructorList?: typeof instructors;
  studentsLoading?: boolean;
  instructorsLoading?: boolean;
  studentsError?: string;
  instructorsError?: string;
} = {}) {
  vi.mocked(useStudents).mockReturnValue({
    students: studentList,
    loading: studentsLoading,
    error: studentsError,
  } as never);

  vi.mocked(useInstructors).mockReturnValue({
    instructors: instructorList,
    loading: instructorsLoading,
    error: instructorsError,
  } as never);
}

function mockWorkouts(data = workouts) {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      data,
    },
  } as never);
}

function renderComponent() {
  return render(<Workouts />);
}

async function fillWorkoutForm() {
  fireEvent.change(screen.getByLabelText("Nome do treino"), {
    target: {
      value: "Treino funcional",
    },
  });

  fireEvent.change(screen.getByLabelText("Modalidade"), {
  target: {
    value: "RUNNING",
  },
});

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: {
      value: "student-1",
    },
  });

  fireEvent.change(screen.getByLabelText("Instrutor"), {
    target: {
      value: "instructor-1",
    },
  });

  fireEvent.change(screen.getByLabelText("Observações"), {
    target: {
      value: "Treino para condicionamento físico.",
    },
  });
}

describe("Workouts", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configureHooks();
    mockWorkouts();

    vi.mocked(api.post).mockResolvedValue({
      data: {
        data: {
          id: "workout-3",
          name: "Treino funcional",
          category: "RUNNING",
          studentId: "student-1",
          instructorId: "instructor-1",
          trainingDays: [],
        },
      },
    } as never);

    vi.mocked(api.delete).mockResolvedValue({} as never);

    vi.mocked(getErrorMessage).mockImplementation(
      (_error, fallback) => fallback as string
    );

    vi.spyOn(window, "confirm").mockReturnValue(true);
  });

  it("deve renderizar o layout e o formulário", () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Treinos",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Crie e acompanhe os planos de treino dos alunos."
      )
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Criar treino",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "Treinos cadastrados",
      })
    ).toBeInTheDocument();
  });

  it("deve exibir os campos do formulário", () => {
    renderComponent();

    expect(screen.getByLabelText("Nome do treino")).toBeInTheDocument();
    expect(screen.getByLabelText("Modalidade")).toBeInTheDocument();
    expect(screen.getByLabelText("Aluno")).toBeInTheDocument();
    expect(screen.getByLabelText("Instrutor")).toBeInTheDocument();
    expect(screen.getByLabelText("Observações")).toBeInTheDocument();
  });

  it("deve carregar os treinos cadastrados", async () => {
    renderComponent();

    expect(
      await screen.findByText("Treino de hipertrofia")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Treino de resistência")
    ).toBeInTheDocument();

    expect(api.get).toHaveBeenCalledWith("/workouts");
  });

    it("deve exibir os dados dos treinos", async () => {
    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    expect(
      screen.getByText("Priorizar execução correta.")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Aluno: Eduardo Machado")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Instrutor: Carlos Instrutor")
    ).toBeInTheDocument();

    expect(
      screen.getByText(/Criado em/)
    ).toBeInTheDocument();

    expect(
      screen.getAllByText(workoutCategoryLabels.STRENGTH)
    ).toHaveLength(2);
  });

  it("deve utilizar os identificadores quando os nomes não estiverem disponíveis", async () => {
    renderComponent();

    await screen.findByText("Treino de resistência");

    expect(
      screen.getByText("Aluno: student-2")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Instrutor: instructor-2")
    ).toBeInTheDocument();
  });

  it("deve exibir mensagem quando não houver treinos", async () => {
    mockWorkouts([]);

    renderComponent();

    expect(
      await screen.findByText("Nenhum treino cadastrado.")
    ).toBeInTheDocument();
  });

  it("deve exibir mensagem de carregamento", () => {
    vi.mocked(api.get).mockReturnValue(
      new Promise(() => { }) as never
    );

    renderComponent();

    expect(
      screen.getByText("Carregando treinos...")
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
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Resposta inválida ao carregar treinos."
    );
  });

  it("deve exibir erro quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao carregar treinos")
    );

    renderComponent();

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao carregar treinos");
  });

  it("deve exibir mensagem padrão quando ocorrer um erro desconhecido no carregamento", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      "erro inesperado"
    );

    renderComponent();

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Não foi possível carregar os treinos."
    );
  });

  it("deve exibir erro retornado pelo hook de alunos", () => {
    configureHooks({
      studentsError: "Erro ao carregar alunos.",
    });

    renderComponent();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Erro ao carregar alunos."
    );
  });

  it("deve exibir erro retornado pelo hook de instrutores", () => {
    configureHooks({
      instructorsError: "Erro ao carregar instrutores.",
    });

    renderComponent();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Erro ao carregar instrutores."
    );
  });

  it("deve exibir somente alunos ativos no formulário", () => {
    renderComponent();

    const studentSelect = screen.getByLabelText("Aluno");

    expect(
      screen.getByRole("option", {
        name: "Eduardo Machado",
      })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("option", {
        name: "Aluno Inativo",
      })
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("option", {
        name: "aluno@email.com",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option", {
        name: "student-4",
      })
    ).toBeInTheDocument();

    expect(studentSelect).toBeInTheDocument();
  });

  it("deve desabilitar os campos enquanto alunos ou instrutores estiverem carregando", () => {
    configureHooks({
      studentsLoading: true,
      instructorsLoading: true,
    });

    renderComponent();

    expect(screen.getByLabelText("Aluno")).toBeDisabled();
    expect(screen.getByLabelText("Instrutor")).toBeDisabled();
    expect(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    ).toBeDisabled();
  });

  it("deve desabilitar a criação quando não houver alunos ativos", () => {
    configureHooks({
      studentList: [],
    });

    renderComponent();

    expect(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    ).toBeDisabled();
  });

  it("deve desabilitar a criação quando não houver instrutores", () => {
    configureHooks({
      instructorList: [],
    });

    renderComponent();

    expect(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    ).toBeDisabled();
  });

  it("deve criar um treino com sucesso", async () => {
    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    await fillWorkoutForm();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/workouts",
        {
          name: "Treino funcional",
          category: "RUNNING",
          notes: "Treino para condicionamento físico.",
          studentId: "student-1",
          instructorId: "instructor-1",
          trainingDays: [],
        }
      );
    });

    expect(
      await screen.findByText("Treino funcional")
    ).toBeInTheDocument();

    expect(showSuccess).toHaveBeenCalledWith(
      "Treino criado com sucesso."
    );

    expect(
      (screen.getByLabelText("Nome do treino") as HTMLInputElement).value
    ).toBe("");

    expect(
      (screen.getByLabelText("Observações") as HTMLTextAreaElement).value
    ).toBe("");
  });

  it("deve criar um treino sem observações", async () => {
    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    fireEvent.change(screen.getByLabelText("Nome do treino"), {
      target: {
        value: "Treino sem observações",
      },
    });

    fireEvent.change(screen.getByLabelText("Aluno"), {
      target: {
        value: "student-1",
      },
    });

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    fireEvent.change(screen.getByLabelText("Observações"), {
      target: {
        value: "   ",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/workouts",
        expect.objectContaining({
          name: "Treino sem observações",
          notes: undefined,
        })
      );
    });
  });

  it("deve limpar os espaços extras do nome e das observações", async () => {
    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    await fillWorkoutForm();

    fireEvent.change(screen.getByLabelText("Nome do treino"), {
      target: {
        value: "  Treino funcional  ",
      },
    });

    fireEvent.change(screen.getByLabelText("Observações"), {
      target: {
        value: "  Observação de teste  ",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/workouts",
        expect.objectContaining({
          name: "Treino funcional",
          notes: "Observação de teste",
        })
      );
    });
  });

  it("deve exibir erro quando a criação do treino falhar", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(
      new Error("Erro ao criar treino")
    );

    vi.mocked(getErrorMessage).mockReturnValue(
      "Erro ao criar treino"
    );

    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    await fillWorkoutForm();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao criar treino");

    expect(showError).toHaveBeenCalledWith(
      "Erro ao criar treino"
    );
  });

  it("deve exibir o estado de salvamento durante a criação", async () => {
    let resolvePost!: (value: unknown) => void;

    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }) as never
    );

    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    await fillWorkoutForm();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    );

    expect(
      screen.getByRole("button", {
        name: "Salvando...",
      })
    ).toBeDisabled();

    resolvePost({
      data: {
        data: {
          id: "workout-3",
          name: "Treino funcional",
          category: "RUNNING",
          studentId: "student-1",
          instructorId: "instructor-1",
        },
      },
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Criar treino",
        })
      ).toBeEnabled();
    });
  });

  it("deve excluir um treino após confirmação", async () => {
    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    const deleteButtons = screen.getAllByRole("button", {
      name: "Excluir treino",
    });

    fireEvent.click(deleteButtons[0]);

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith(
        "/workouts/workout-1"
      );
    });

    expect(
      screen.queryByText("Treino de hipertrofia")
    ).not.toBeInTheDocument();

    expect(showSuccess).toHaveBeenCalledWith(
      "Treino excluído com sucesso."
    );
  });

  it("não deve excluir um treino quando a operação for cancelada", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);

    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Excluir treino",
      })[0]
    );

    expect(window.confirm).toHaveBeenCalledWith(
      'Excluir o treino "Treino de hipertrofia"?'
    );

    expect(api.delete).not.toHaveBeenCalled();

    expect(
      screen.getByText("Treino de hipertrofia")
    ).toBeInTheDocument();
  });

  it("deve exibir erro quando a exclusão do treino falhar", async () => {
    vi.mocked(api.delete).mockRejectedValueOnce(
      new Error("Erro ao excluir treino")
    );

    vi.mocked(getErrorMessage).mockReturnValue(
      "Erro ao excluir treino"
    );

    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Excluir treino",
      })[0]
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao excluir treino");

    expect(showError).toHaveBeenCalledWith(
      "Erro ao excluir treino"
    );

    expect(
      screen.getByText("Treino de hipertrofia")
    ).toBeInTheDocument();
  });

  it("deve ignorar categorias inválidas selecionadas no formulário", () => {
    renderComponent();

    const categorySelect = screen.getByLabelText(
      "Modalidade"
    ) as HTMLSelectElement;

    const originalCategory = categorySelect.value;

    fireEvent.change(categorySelect, {
      target: {
        value: "INVALID_CATEGORY",
      },
    });

    expect(categorySelect.value).toBe(originalCategory);
  });

  it("deve voltar à categoria padrão após criar um treino", async () => {
    renderComponent();

    await screen.findByText("Treino de hipertrofia");

    await fillWorkoutForm();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Criar treino",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalled();
    });

    await waitFor(() => {
      expect(
        (screen.getByLabelText("Modalidade") as HTMLSelectElement).value
      ).toBe("STRENGTH");
    });
  });

  it("não deve atualizar o estado quando os treinos forem carregados após a desmontagem", async () => {
  let resolveGet!: (value: unknown) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((resolve) => {
      resolveGet = resolve;
    }) as never
  );

  const { unmount } = renderComponent();

  unmount();

  await act(async () => {
    resolveGet({
      data: {
        data: workouts,
      },
    });
  });
});

it("não deve atualizar o estado quando ocorrer um erro após a desmontagem", async () => {
  let rejectGet!: (reason: unknown) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((_, reject) => {
      rejectGet = reject;
    }) as never
  );

  const { unmount } = renderComponent();

  unmount();

  await act(async () => {
    rejectGet(new Error("Erro após desmontagem"));
  });
});
});