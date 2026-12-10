import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";

import Assessments from "./index";
import { api } from "../../services/api";
import { useStudents } from "../../hooks/useStudents";
import { useInstructors } from "../../hooks/useInstructors";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

// =====================================================
// MOCKS
// =====================================================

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
    children: ReactNode;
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

// =====================================================
// FIXTURES
// =====================================================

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
  },
];

const assessments = [
  {
    id: "assessment-1",
    createdAt: "2026-01-15T10:00:00.000Z",
    weight: 80,
    height: 1.8,
    bmi: 24.69,
    bodyFatPercentage: 15,
    muscleMass: 65,
    observations: "Boa evolução física.",
  },
  {
    id: "assessment-2",
    createdAt: "2026-02-15T10:00:00.000Z",
    weight: 78.5,
    height: 1.8,
    bmi: 24.23,
    bodyFatPercentage: 13.5,
    muscleMass: 66,
    observations: "Melhora na composição corporal.",
  },
];

const createdAssessment = {
  id: "assessment-3",
  createdAt: "2026-03-15T10:00:00.000Z",
  weight: 75,
  height: 1.8,
  bmi: 23.15,
  bodyFatPercentage: 12,
  muscleMass: 67,
  observations: "Nova avaliação.",
};

// =====================================================
// HELPERS
// =====================================================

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

type MockAssessment = {
  id: string;
  createdAt: string;
  weight?: number | string | null;
  height?: number | string | null;
  bmi?: number | string | null;
  bodyFatPercentage?: number | string | null;
  muscleMass?: number | string | null;
  observations?: string | null;
  photos?: {
    id: string;
    frontPhotoUrl?: string | null;
    leftSidePhotoUrl?: string | null;
    rightSidePhotoUrl?: string | null;
    backPhotoUrl?: string | null;
  } | null;
};

function mockAssessments(
  records: MockAssessment[] = assessments
) {
  vi.mocked(api.get).mockResolvedValue({
    data: {
      data: records,
    },
  } as never);
}

function renderComponent() {
  return render(<Assessments />);
}

async function waitForAssessments() {
  await screen.findByText("Boa evolução física.");
}

function fillAssessmentForm() {
  fireEvent.change(screen.getByLabelText("Instrutor"), {
    target: {
      value: "instructor-1",
    },
  });

  fireEvent.change(screen.getByLabelText("Peso (kg)"), {
    target: {
      value: "75",
    },
  });

  fireEvent.change(screen.getByLabelText("Altura (m)"), {
    target: {
      value: "1.80",
    },
  });

  fireEvent.change(
    screen.getByLabelText("Gordura corporal (%)"),
    {
      target: {
        value: "12",
      },
    }
  );

  fireEvent.change(screen.getByLabelText("Massa muscular (kg)"), {
    target: {
      value: "67",
    },
  });

  fireEvent.change(screen.getByLabelText("Observações"), {
    target: {
      value: "Nova avaliação.",
    },
  });
}

// =====================================================
// TESTS
// =====================================================

describe("Assessments", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    configureHooks();
    mockAssessments();

    vi.mocked(api.post).mockResolvedValue({
      data: {
        data: createdAssessment,
      },
    } as never);

    vi.mocked(api.delete).mockResolvedValue({} as never);

    vi.mocked(getErrorMessage).mockImplementation(
      (_error, fallback) => fallback as string
    );

    vi.spyOn(window, "confirm").mockReturnValue(true);

  });

  it("deve ignorar a resposta de uma requisição anterior após trocar o aluno", async () => {
  let resolveFirstRequest!: (value: {
    data: { data: typeof assessments };
  }) => void;

  const firstRequest = new Promise<{
    data: { data: typeof assessments };
  }>((resolve) => {
    resolveFirstRequest = resolve;
  });

  vi.mocked(api.get)
  .mockImplementationOnce(() => firstRequest)
  .mockResolvedValueOnce({
    data: {
      data: [],
    },
  });

  renderComponent();

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-1"
    );
  });

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: {
      value: "student-3",
    },
  });

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-3"
    );
  });

  resolveFirstRequest({
    data: {
      data: assessments,
    },
  });

 await waitFor(() => {
  expect(
    screen.getByText(
      "Selecione um aluno para consultar ou registre uma avaliação."
    )
  ).toBeInTheDocument();
});

expect(screen.queryByText("Erro na requisição antiga")).not.toBeInTheDocument();
});

it("deve ignorar erros de requisições anteriores após trocar o aluno", async () => {
  let rejectFirstRequest!: (reason?: unknown) => void;

  const firstRequest = new Promise((_, reject) => {
    rejectFirstRequest = reject;
  });

  vi.mocked(api.get)
  .mockImplementationOnce(() => firstRequest)
  .mockResolvedValueOnce({
    data: {
      data: [],
    },
  });

  renderComponent();

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-1"
    );
  });

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: {
      value: "student-3",
    },
  });

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-3"
    );
  });

  rejectFirstRequest(new Error("Erro na requisição antiga"));

  await waitFor(() => {
  expect(
    screen.getByText(
      "Selecione um aluno para consultar ou registre uma avaliação."
    )
  ).toBeInTheDocument();
});

expect(
  screen.queryByText("Erro na requisição antiga")
).not.toBeInTheDocument();

  expect(
    screen.queryByText("Erro na requisição antiga")
  ).not.toBeInTheDocument();
});

  

  // ---------------------------------------------------
  // RENDERIZAÇÃO
  // ---------------------------------------------------

  it("deve renderizar o layout da página", () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Avaliações",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Registre e consulte as avaliações físicas dos alunos."
      )
    ).toBeInTheDocument();
  });

  it("deve renderizar o formulário de nova avaliação", () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Nova avaliação",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Instrutor")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Peso (kg)")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Altura (m)")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Gordura corporal (%)")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Massa muscular (kg)")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Observações")
    ).toBeInTheDocument();
  });

  it("deve renderizar a seção de fotos de evolução", () => {
    renderComponent();

    expect(
      screen.getByText("Fotos de evolução no Cloudinary")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Frente")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Lado esquerdo")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Lado direito")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Costas")
    ).toBeInTheDocument();

    expect(
      screen.getByLabelText("Observações das fotos")
    ).toBeInTheDocument();
  });

  it("deve renderizar o histórico de avaliações", () => {
    renderComponent();

    expect(
      screen.getByRole("heading", {
        name: "Histórico de avaliações",
      })
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------
  // ALUNOS E INSTRUTORES
  // ---------------------------------------------------

  it("deve selecionar automaticamente o primeiro aluno ativo", async () => {
    renderComponent();

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/assessments/student/student-1"
      );
    });

    expect(
      (screen.getByLabelText("Aluno") as HTMLSelectElement).value
    ).toBe("student-1");
  });

  it("deve carregar as avaliações ao trocar o aluno selecionado", async () => {
    renderComponent();

    // Aguarda o carregamento inicial
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/assessments/student/student-1"
      );
    });

    // Seleciona outro aluno ativo
    fireEvent.change(screen.getByLabelText("Aluno"), {
      target: {
        value: "student-3",
      },
    });

    // Verifica se o aluno foi atualizado
    expect(
      (screen.getByLabelText("Aluno") as HTMLSelectElement).value
    ).toBe("student-3");

    // Verifica se a API buscou as avaliações do novo aluno
    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/assessments/student/student-3"
      );
    });
  });

  it("deve exibir somente alunos ativos", () => {
    renderComponent();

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
  });

  it("deve utilizar o email quando o nome do aluno não estiver disponível", () => {
    renderComponent();

    expect(
      screen.getByRole("option", {
        name: "aluno@email.com",
      })
    ).toBeInTheDocument();
  });

  it("deve utilizar o identificador quando nome e email estiverem ausentes", () => {
    renderComponent();

    expect(
      screen.getByRole("option", {
        name: "student-4",
      })
    ).toBeInTheDocument();
  });

  it("deve exibir os instrutores disponíveis", () => {
    renderComponent();

    expect(
      screen.getByRole("option", {
        name: "Carlos Instrutor",
      })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option", {
        name: "instructor-2",
      })
    ).toBeInTheDocument();
  });

  it("deve desabilitar o seletor de alunos durante o carregamento", () => {
    configureHooks({
      studentsLoading: true,
    });

    renderComponent();

    expect(
      screen.getByLabelText("Aluno")
    ).toBeDisabled();
  });

  it("deve desabilitar o seletor de instrutores durante o carregamento", () => {
    configureHooks({
      instructorsLoading: true,
    });

    renderComponent();

    expect(
      screen.getByLabelText("Instrutor")
    ).toBeDisabled();
  });

  it("deve exibir erro retornado pelo hook de alunos", () => {
    configureHooks({
      studentsError: "Erro ao carregar alunos.",
    });

    renderComponent();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Erro ao carregar alunos.");
  });

  it("deve exibir erro retornado pelo hook de instrutores", () => {
    configureHooks({
      instructorsError: "Erro ao carregar instrutores.",
    });

    renderComponent();

    expect(
      screen.getByRole("alert")
    ).toHaveTextContent("Erro ao carregar instrutores.");
  });

  it("deve exibir o estado vazio quando não houver alunos ativos", async () => {
    configureHooks({
      studentList: [
        {
          id: "student-2",
          active: false,
          user: {
            name: "Aluno Inativo",
            email: "inativo@email.com",
          },
        },
      ],
    });

    renderComponent();

    expect(
      await screen.findByText(
        "Selecione um aluno para consultar ou registre uma avaliação."
      )
    ).toBeInTheDocument();

    expect(api.get).not.toHaveBeenCalled();
  });

  // ---------------------------------------------------
  // CARREGAMENTO DAS AVALIAÇÕES
  // ---------------------------------------------------

  it("deve carregar as avaliações do aluno selecionado", async () => {
    renderComponent();

    await waitForAssessments();

    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-1"
    );
  });

  it("deve exibir as avaliações cadastradas", async () => {
    renderComponent();

    await waitForAssessments();

    expect(
      screen.getByText("Melhora na composição corporal.")
    ).toBeInTheDocument();

    expect(
      screen.getByText("Boa evolução física.")
    ).toBeInTheDocument();
  });

  it("deve exibir mensagem de carregamento", () => {
    vi.mocked(api.get).mockReturnValue(
      new Promise(() => { }) as never
    );

    renderComponent();

    expect(
      screen.getByText("Carregando avaliações...")
    ).toBeInTheDocument();
  });

  it("deve exibir mensagem quando não houver avaliações", async () => {
    mockAssessments([]);

    renderComponent();

    expect(
      await screen.findByText(
        "Selecione um aluno para consultar ou registre uma avaliação."
      )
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
      "Resposta inválida ao carregar avaliações."
    );
  });

  it("deve exibir erro quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao carregar avaliações")
    );

    renderComponent();

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao carregar avaliações");
  });

  it("deve exibir mensagem padrão quando ocorrer erro desconhecido", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      "erro inesperado"
    );

    renderComponent();

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent(
      "Não foi possível carregar as avaliações."
    );
  });

  // ---------------------------------------------------
  // MÉTRICAS
  // ---------------------------------------------------

  it("deve formatar corretamente as métricas da avaliação", async () => {
    renderComponent();

    await waitForAssessments();

    expect(screen.getByText("80 kg")).toBeInTheDocument();
    expect(screen.getAllByText("1,8 m")).toHaveLength(2);
    expect(screen.getByText("24,69")).toBeInTheDocument();
    expect(screen.getByText("15 %")).toBeInTheDocument();
  });

  it("deve exibir travessão quando as métricas estiverem ausentes", async () => {
    mockAssessments([
      {
        id: "assessment-empty",
        createdAt: "2026-03-15T10:00:00.000Z",
      },
    ]);

    renderComponent();

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Excluir",
        })
      ).toBeInTheDocument();
    });

    const dashes = screen.getAllByText("—");

    expect(dashes).toHaveLength(4);
  });

  it("deve exibir travessão para valores numéricos inválidos", async () => {
    mockAssessments([
      {
        id: "assessment-invalid",
        createdAt: "2026-03-15T10:00:00.000Z",
        weight: "inválido",
        height: "inválido",
        bmi: "inválido",
        bodyFatPercentage: "inválido",
      },
    ]);

    renderComponent();

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Excluir",
        })
      ).toBeInTheDocument();
    });

    expect(screen.getAllByText("—")).toHaveLength(4);
  });

  it("deve exibir as observações da avaliação", async () => {
    renderComponent();

    await waitForAssessments();

    expect(
      screen.getByText("Boa evolução física.")
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------
  // CRIAÇÃO DE AVALIAÇÕES
  // ---------------------------------------------------

  it("deve registrar uma avaliação com sucesso", async () => {
    renderComponent();

    await waitForAssessments();

    fillAssessmentForm();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/assessments",
        {
          studentId: "student-1",
          instructorId: "instructor-1",
          weight: 75,
          height: 1.8,
          bodyFatPercentage: 12,
          muscleMass: 67,
          observations: "Nova avaliação.",
        }
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Avaliação registrada com sucesso."
    );

    expect(
      screen.getByLabelText("Peso (kg)")
    ).toHaveValue(null);
  });

  it("deve registrar avaliação sem métricas opcionais", async () => {
    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/assessments",
        {
          studentId: "student-1",
          instructorId: "instructor-1",
          weight: undefined,
          height: undefined,
          bodyFatPercentage: undefined,
          muscleMass: undefined,
          observations: undefined,
        }
      );
    });
  });

  it("deve limpar os campos após registrar uma avaliação", async () => {
    renderComponent();

    await waitForAssessments();

    fillAssessmentForm();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    await waitFor(() => {
      expect(
        screen.getByLabelText("Peso (kg")
      ).toBeInTheDocument();
    }).catch(() => { });

    await waitFor(() => {
      expect(
        (screen.getByLabelText("Peso (kg)") as HTMLInputElement).value
      ).toBe("");
    });

    expect(
      (screen.getByLabelText("Altura (m)") as HTMLInputElement).value
    ).toBe("");

    expect(
      (screen.getByLabelText("Gordura corporal (%)") as HTMLInputElement).value
    ).toBe("");

    expect(
      (screen.getByLabelText("Massa muscular (kg)") as HTMLInputElement).value
    ).toBe("");

    expect(
      (screen.getByLabelText("Observações") as HTMLTextAreaElement).value
    ).toBe("");
  });

  it("deve exibir estado de salvamento durante o registro", async () => {
    let resolvePost!: (value: unknown) => void;

    vi.mocked(api.post).mockReturnValue(
      new Promise((resolve) => {
        resolvePost = resolve;
      }) as never
    );

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    expect(
      screen.getByRole("button", {
        name: "Salvando...",
      })
    ).toBeDisabled();

    resolvePost({
      data: {
        data: createdAssessment,
      },
    });

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Registrar avaliação",
        })
      ).toBeEnabled();
    });
  });

  it("deve exibir erro quando o registro da avaliação falhar", async () => {
    vi.mocked(api.post).mockRejectedValueOnce(
      new Error("Erro ao registrar avaliação")
    );

    vi.mocked(getErrorMessage).mockReturnValue(
      "Erro ao registrar avaliação"
    );

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao registrar avaliação");

    expect(showError).toHaveBeenCalledWith(
      "Erro ao registrar avaliação"
    );
  });

  it("deve limpar espaços extras das observações", async () => {
    renderComponent();

    await waitForAssessments();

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
        name: "Registrar avaliação",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        "/assessments",
        expect.objectContaining({
          observations: undefined,
        })
      );
    });
  });

  // ---------------------------------------------------
  // EXCLUSÃO
  // ---------------------------------------------------

  it("deve excluir uma avaliação após confirmação", async () => {
    renderComponent();

    await waitForAssessments();

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Excluir",
      })[0]
    );

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith(
        "/assessments/assessment-1"
      );
    });

    expect(showSuccess).toHaveBeenCalledWith(
      "Avaliação excluída com sucesso."
    );

    expect(
      screen.queryByText("Boa evolução física.")
    ).not.toBeInTheDocument();
  });

  it("não deve excluir avaliação quando a operação for cancelada", async () => {
    vi.mocked(window.confirm).mockReturnValue(false);

    renderComponent();

    await waitForAssessments();

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Excluir",
      })[0]
    );

    expect(window.confirm).toHaveBeenCalledWith(
      "Excluir esta avaliação?"
    );

    expect(api.delete).not.toHaveBeenCalled();

    expect(
      screen.getByText("Boa evolução física.")
    ).toBeInTheDocument();
  });

  it("deve exibir erro quando a exclusão falhar", async () => {
    vi.mocked(api.delete).mockRejectedValueOnce(
      new Error("Erro ao excluir avaliação")
    );

    vi.mocked(getErrorMessage).mockReturnValue(
      "Erro ao excluir avaliação"
    );

    renderComponent();

    await waitForAssessments();

    fireEvent.click(
      screen.getAllByRole("button", {
        name: "Excluir",
      })[0]
    );

    expect(
      await screen.findByRole("alert")
    ).toHaveTextContent("Erro ao excluir avaliação");

    expect(showError).toHaveBeenCalledWith(
      "Erro ao excluir avaliação"
    );

    expect(
      screen.getByText("Boa evolução física.")
    ).toBeInTheDocument();
  });

  // ---------------------------------------------------
  // FOTOS DE EVOLUÇÃO
  // ---------------------------------------------------

  it("deve aceitar uma imagem JPG", () => {
    renderComponent();

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    expect(
      screen.getByText(/frente.jpg/)
    ).toBeInTheDocument();

    expect(showError).not.toHaveBeenCalled();
  });

  it("deve aceitar uma imagem PNG", () => {
    renderComponent();

    const file = new File(["imagem"], "frente.png", {
      type: "image/png",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    expect(
      screen.getByText(/frente.png/)
    ).toBeInTheDocument();
  });

  it("deve aceitar uma imagem WebP", () => {
    renderComponent();

    const file = new File(["imagem"], "frente.webp", {
      type: "image/webp",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    expect(
      screen.getByText(/frente.webp/)
    ).toBeInTheDocument();
  });

  it("deve rejeitar arquivos que não sejam imagens permitidas", () => {
    renderComponent();

    const file = new File(["arquivo"], "documento.pdf", {
      type: "application/pdf",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    expect(showError).toHaveBeenCalledWith(
      "Envie uma imagem JPG, PNG ou WebP."
    );

    expect(
      screen.queryByText(/documento.pdf/)
    ).not.toBeInTheDocument();
  });

  it("deve rejeitar imagens maiores que 5 MB", () => {
    renderComponent();

    const file = new File(
      [new ArrayBuffer(6 * 1024 * 1024)],
      "imagem-grande.png",
      {
        type: "image/png",
      }
    );

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    expect(showError).toHaveBeenCalledWith(
      "Cada imagem deve ter no máximo 5 MB."
    );

    expect(
      screen.queryByText(/imagem-grande.png/)
    ).not.toBeInTheDocument();
  });

  it("deve enviar as fotos após registrar a avaliação", async () => {
    const photos = {
      id: "photos-1",
      frontPhotoUrl: "https://example.com/front.jpg",
      leftSidePhotoUrl: null,
      rightSidePhotoUrl: null,
      backPhotoUrl: null,
      notes: "Fotos da evolução.",
    };

    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          data: createdAssessment,
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: photos,
        },
      } as never);

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    fireEvent.change(
      screen.getByLabelText("Observações das fotos"),
      {
        target: {
          value: "  Fotos da evolução.  ",
        },
      }
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(2);
    });

    expect(api.post).toHaveBeenNthCalledWith(
      2,
      "/progress-photos/upload",
      expect.any(FormData)
    );

    const formData = vi.mocked(api.post).mock.calls[1][1] as FormData;

    expect(formData.get("assessmentId")).toBe("assessment-3");
    expect(formData.get("notes")).toBe("Fotos da evolução.");
    expect(formData.get("frontPhoto")).toBeInstanceOf(File);

    expect(showSuccess).toHaveBeenCalledWith(
      "Avaliação registrada e fotos enviadas ao Cloudinary."
    );

    expect(
      await screen.findByAltText("Foto de evolução: frente")
    ).toHaveAttribute(
      "src",
      "https://example.com/front.jpg"
    );
  });

  it("deve exibir erro quando o envio das fotos falhar", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          data: createdAssessment,
        },
      } as never)
      .mockRejectedValueOnce(
        new Error("Falha no upload")
      );

    vi.mocked(getErrorMessage).mockReturnValue(
      "Falha no upload"
    );

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    expect(
      await screen.findByText(
        "A avaliação foi salva, mas as fotos não foram enviadas: Falha no upload"
      )
    ).toBeInTheDocument();

    expect(showError).toHaveBeenCalledWith(
      "Falha no upload"
    );

    expect(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    ).toBeInTheDocument();
  });

  it("deve permitir tentar novamente o envio das fotos", async () => {
    const photos = {
      id: "photos-1",
      frontPhotoUrl: "https://example.com/front.jpg",
    };

    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          data: createdAssessment,
        },
      } as never)
      .mockRejectedValueOnce(new Error("Falha no upload"))
      .mockResolvedValueOnce({
        data: {
          data: photos,
        },
      } as never);

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    await screen.findByRole("button", {
      name: "Tentar novamente",
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Tentar novamente",
      })
    );

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledTimes(3);
    });

    expect(
      await screen.findByAltText("Foto de evolução: frente")
    ).toBeInTheDocument();
  });

  it("deve permitir descartar fotos após falha no envio", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          data: createdAssessment,
        },
      } as never)
      .mockRejectedValueOnce(new Error("Falha no upload"));

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    fireEvent.click(
      await screen.findByRole("button", {
        name: "Descartar",
      })
    );

    await waitFor(() => {
      expect(
        screen.queryByRole("button", {
          name: "Tentar novamente",
        })
      ).not.toBeInTheDocument();
    });

    expect(
      screen.queryByText(/frente.jpg/)
    ).not.toBeInTheDocument();
  });

  it("deve exibir erro quando a resposta do upload for inválida", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          data: createdAssessment,
        },
      } as never)
      .mockResolvedValueOnce({
        data: {
          data: {},
        },
      } as never);

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    expect(
      await screen.findByText(
        "A avaliação foi salva, mas as fotos não foram enviadas: Não foi possível enviar as fotos."
      )
    ).toBeInTheDocument();
  });

  it("deve desabilitar a seleção de aluno enquanto houver fotos pendentes", async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({
        data: {
          data: createdAssessment,
        },
      } as never)
      .mockRejectedValueOnce(new Error("Falha no upload"));

    renderComponent();

    await waitForAssessments();

    fireEvent.change(screen.getByLabelText("Instrutor"), {
      target: {
        value: "instructor-1",
      },
    });

    const file = new File(["imagem"], "frente.jpg", {
      type: "image/jpeg",
    });

    fireEvent.change(screen.getByLabelText("Frente"), {
      target: {
        files: [file],
      },
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Registrar avaliação",
      })
    );

    await screen.findByRole("button", {
      name: "Tentar novamente",
    });

    expect(
      screen.getByLabelText("Aluno")
    ).toBeDisabled();
  });

  it("deve ignorar a alteração quando nenhum arquivo for selecionado", () => {
  renderComponent();

  fireEvent.change(screen.getByLabelText("Frente"), {
    target: {
      files: [],
    },
  });

  expect(showError).not.toHaveBeenCalled();

  expect(
    screen.queryByText(/frente\.jpg/)
  ).not.toBeInTheDocument();
});

  // ---------------------------------------------------
  // FOTOS EXISTENTES NO HISTÓRICO
  // ---------------------------------------------------

  it("deve exibir fotos de evolução já cadastradas", async () => {
    mockAssessments([
      {
        id: "assessment-photos",
        createdAt: "2026-03-15T10:00:00.000Z",
        photos: {
          id: "photos-1",
          frontPhotoUrl: "https://example.com/front.jpg",
          leftSidePhotoUrl: "https://example.com/left.jpg",
          rightSidePhotoUrl: "https://example.com/right.jpg",
          backPhotoUrl: "https://example.com/back.jpg",
        },
      },
    ]);

    renderComponent();

    expect(
      await screen.findByAltText("Foto de evolução: frente")
    ).toBeInTheDocument();

    expect(
      screen.getByAltText("Foto de evolução: lado esquerdo")
    ).toBeInTheDocument();

    expect(
      screen.getByAltText("Foto de evolução: lado direito")
    ).toBeInTheDocument();

    expect(
      screen.getByAltText("Foto de evolução: costas")
    ).toBeInTheDocument();
  });

  it("deve exibir somente fotos que possuem URL", async () => {
    mockAssessments([
      {
        id: "assessment-photos",
        createdAt: "2026-03-15T10:00:00.000Z",
        photos: {
          id: "photos-1",
          frontPhotoUrl: "https://example.com/front.jpg",
          leftSidePhotoUrl: null,
          rightSidePhotoUrl: undefined,
          backPhotoUrl: null,
        },
      },
    ]);

    renderComponent();

    expect(
      await screen.findByAltText("Foto de evolução: frente")
    ).toBeInTheDocument();

    expect(
      screen.queryByAltText("Foto de evolução: costas")
    ).not.toBeInTheDocument();
  });
});