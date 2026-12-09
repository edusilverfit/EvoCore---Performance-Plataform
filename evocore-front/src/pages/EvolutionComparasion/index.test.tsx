import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import EvolutionComparison from "./index";
import { api } from "../../services/api";
import { useStudents } from "../../hooks/useStudents";

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: vi.fn(),
}));

vi.mock("../../components/sidebar", () => ({
  default: () => <aside>Sidebar</aside>,
}));

const mockStudents = [
  {
    id: "student-1",
    active: true,
    user: {
      name: "João Silva",
      email: "joao@email.com",
    },
  },
  {
    id: "student-2",
    active: true,
    user: {
      name: "Maria Oliveira",
      email: "maria@email.com",
    },
  },
  {
    id: "student-3",
    active: true,
  },
];

function renderComponent() {
  return render(<EvolutionComparison />);
}

describe("EvolutionComparison", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(useStudents).mockReturnValue({
      students: mockStudents,
      loading: false,
      error: "",
      reload: vi.fn(),
      setStudents: vi.fn(),
    });

    vi.mocked(api.get).mockResolvedValue({
      data: {
        data: [],
      },
    });
  });

  // Os testes serão adicionados aqui

it("deve renderizar o título e a descrição", () => {
  renderComponent();

  expect(
    screen.getByRole("heading", {
      name: "Comparativo Físico",
    })
  ).toBeInTheDocument();

  expect(
    screen.getByText("Compare a primeira e a última avaliação.")
  ).toBeInTheDocument();
});

it("deve renderizar o seletor de alunos", () => {
  renderComponent();

  expect(screen.getByLabelText("Aluno")).toBeInTheDocument();

  expect(screen.getByRole("option", { name: "João Silva" })).toBeInTheDocument();

  expect(
    screen.getByRole("option", { name: "Maria Oliveira" })
  ).toBeInTheDocument();
});

it("deve exibir aluno sem nome cadastrado", () => {
  renderComponent();

  expect(
    screen.getByRole("option", { name: "Aluno sem nome" })
  ).toBeInTheDocument();
});

it("deve solicitar a seleção de um aluno inicialmente", () => {
  renderComponent();

  expect(
    screen.getByText("Selecione um aluno para visualizar o comparativo.")
  ).toBeInTheDocument();

  expect(api.get).not.toHaveBeenCalled();
});

it("deve carregar as avaliações ao selecionar um aluno", async () => {
  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-1"
    );
  });
});

it("deve exibir mensagem quando não houver avaliações", async () => {
  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  await waitFor(() => {
    expect(
      screen.getByText("São necessárias pelo menos duas avaliações.")
    ).toBeInTheDocument();
  });
});

it("deve exibir mensagem de erro quando a API falhar", async () => {
  vi.mocked(api.get).mockRejectedValueOnce(new Error("Erro na API"));

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  expect(
    await screen.findByRole("alert")
  ).toHaveTextContent(
    "Não foi possível carregar a evolução deste aluno."
  );
});

it("deve tratar resposta inválida da API como lista vazia", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: null,
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  expect(
    await screen.findByText("São necessárias pelo menos duas avaliações.")
  ).toBeInTheDocument();
});

it("deve limpar as avaliações ao desmarcar o aluno", async () => {
  renderComponent();

  const select = screen.getByLabelText("Aluno");

  fireEvent.change(select, {
    target: { value: "student-1" },
  });

  await waitFor(() => {
    expect(api.get).toHaveBeenCalledWith(
      "/assessments/student/student-1"
    );
  });

  fireEvent.change(select, {
    target: { value: "" },
  });

  expect(
    screen.getByText("Selecione um aluno para visualizar o comparativo.")
  ).toBeInTheDocument();
});

it("deve exibir o comparativo com duas avaliações", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: mockAssessments,
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  expect(await screen.findByRole("heading", { name: "Antes" }))
    .toBeInTheDocument();

  expect(screen.getByRole("heading", { name: "Depois" }))
    .toBeInTheDocument();
});

it("deve exibir as diferenças das medidas físicas", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: mockAssessments,
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  await screen.findByRole("heading", { name: "Depois" });

  expect(screen.getByText("Peso")).toBeInTheDocument();
  expect(screen.getByText("-8.00 kg")).toBeInTheDocument();

  expect(screen.getByText("Gordura corporal")).toBeInTheDocument();
  expect(screen.getByText("-5.00 %")).toBeInTheDocument();

  expect(screen.getByText("Massa muscular")).toBeInTheDocument();
  expect(screen.getByText("+3.00 kg")).toBeInTheDocument();

  expect(screen.getByText("IMC")).toBeInTheDocument();
  expect(screen.getByText("-2.70")).toBeInTheDocument();
});

it("deve exibir as fotos de antes e depois", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: mockAssessments,
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  const images = await screen.findAllByRole("img");

  expect(images).toHaveLength(2);
  expect(images[0]).toHaveAttribute(
    "src",
    "https://example.com/before.jpg"
  );
  expect(images[1]).toHaveAttribute(
    "src",
    "https://example.com/after.jpg"
  );
});

it("deve exibir a mensagem quando as fotos não estiverem disponíveis", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: [
        {
          ...mockAssessments[0],
          photos: null,
        },
        {
          ...mockAssessments[1],
          photos: null,
        },
      ],
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  expect(
    await screen.findAllByText("Foto frontal não disponível")
  ).toHaveLength(2);
});

it("deve ordenar as avaliações pela data antes de comparar", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: [...mockAssessments].reverse(),
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  await screen.findByRole("heading", { name: "Depois" });

  const images = screen.getAllByRole("img");

  expect(images[0]).toHaveAttribute(
    "src",
    "https://example.com/before.jpg"
  );
  expect(images[1]).toHaveAttribute(
    "src",
    "https://example.com/after.jpg"
  );
});

it("deve exibir traços quando as medidas não estiverem disponíveis", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: [
        {
          id: "assessment-1",
          createdAt: "2026-01-10T12:00:00.000Z",
          weight: null,
          bodyFatPercentage: null,
          muscleMass: null,
          bmi: null,
        },
        {
          id: "assessment-2",
          createdAt: "2026-06-10T12:00:00.000Z",
          weight: null,
          bodyFatPercentage: null,
          muscleMass: null,
          bmi: null,
        },
      ],
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  await screen.findByRole("heading", { name: "Depois" });

  expect(screen.getAllByText("—")).toHaveLength(4);
});

it("deve exibir zero quando não houver diferença entre as medidas", async () => {
  const assessments = [
    {
      ...mockAssessments[0],
      weight: 80,
      bodyFatPercentage: 20,
      muscleMass: 35,
      bmi: 25,
    },
    {
      ...mockAssessments[1],
      weight: 80,
      bodyFatPercentage: 20,
      muscleMass: 35,
      bmi: 25,
    },
  ];

  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: assessments,
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  await screen.findByRole("heading", { name: "Depois" });

    expect(screen.getAllByText("0.00 kg")).toHaveLength(2);
    expect(screen.getByText("0.00 %")).toBeInTheDocument();
    expect(screen.getByText("0.00", { selector: "h2" })).toBeInTheDocument();
});

it("deve exibir mensagem quando houver apenas uma avaliação", async () => {
  vi.mocked(api.get).mockResolvedValueOnce({
    data: {
      data: [mockAssessments[0]],
    },
  });

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  expect(
    await screen.findByText("São necessárias pelo menos duas avaliações.")
  ).toBeInTheDocument();
});

it("deve exibir carregamento enquanto busca os alunos", () => {
  vi.mocked(useStudents).mockReturnValue({
    students: mockStudents,
    loading: true,
    error: "",
    reload: vi.fn(),
    setStudents: vi.fn(),
  });

  renderComponent();

  expect(screen.getByText("Carregando...")).toBeInTheDocument();
});

it("deve exibir carregamento enquanto busca as avaliações", async () => {
  let resolveRequest!: (value: {
    data: {
      data: typeof mockAssessments;
    };
  }) => void;

  vi.mocked(api.get).mockReturnValueOnce(
    new Promise((resolve) => {
      resolveRequest = resolve;
    })
  );

  renderComponent();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-1" },
  });

  expect(screen.getByText("Carregando...")).toBeInTheDocument();

  resolveRequest({
    data: {
      data: mockAssessments,
    },
  });

  expect(
    await screen.findByRole("heading", { name: "Depois" })
  ).toBeInTheDocument();
});

it("não deve atualizar o estado se a requisição terminar após desmontar o componente", async () => {
  let resolveRequest!: (value: {
    data: { data: typeof mockAssessments };
  }) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((resolve) => {
      resolveRequest = resolve;
    })
  );

  const { unmount } = renderComponent();

  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "student-1" },
  });

  unmount();

  resolveRequest({
    data: { data: mockAssessments },
  });

  await Promise.resolve();
  await Promise.resolve();
});

it("não deve atualizar o estado se a requisição falhar após desmontar o componente", async () => {
  let rejectRequest!: (error: Error) => void;

  vi.mocked(api.get).mockReturnValue(
    new Promise((_, reject) => {
      rejectRequest = reject;
    })
  );

  const { unmount } = renderComponent();

  fireEvent.change(screen.getByRole("combobox"), {
    target: { value: "student-1" },
  });

  unmount();

  rejectRequest(new Error("Erro na requisição"));

  await Promise.resolve();
  await Promise.resolve();
});
});

const mockAssessments = [
  {
    id: "assessment-1",
    weight: 90,
    bodyFatPercentage: 25,
    muscleMass: 35,
    bmi: 29.5,
    createdAt: "2026-01-10T12:00:00.000Z",
    photos: {
      frontPhotoUrl: "https://example.com/before.jpg",
    },
  },
  {
    id: "assessment-2",
    weight: 82,
    bodyFatPercentage: 20,
    muscleMass: 38,
    bmi: 26.8,
    createdAt: "2026-06-10T12:00:00.000Z",
    photos: {
      frontPhotoUrl: "https://example.com/after.jpg",
    },
  },
];