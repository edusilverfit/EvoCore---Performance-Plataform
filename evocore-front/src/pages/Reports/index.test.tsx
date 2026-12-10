import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";

import Reports from "./index";
import { api } from "../../services/api";
import { useStudents } from "../../hooks/useStudents";

vi.mock("../../components/ManagementLayout", () => ({
  default: ({
    title,
    description,
    children,
  }: {
    title: string;
    description: string;
    children: ReactNode;
  }) => (
    <main>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
    </main>
  ),
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

const mockStudents = [
  {
    id: "student-1",
    active: true,
    user: {
      name: "João da Silva",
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
    active: false,
    user: {
      name: "Pedro Santos",
      email: "pedro@email.com",
    },
  },
];

function mockStudentsHook({
  students = mockStudents,
  loading = false,
  error = null,
}: {
  students?: typeof mockStudents;
  loading?: boolean;
  error?: string | null;
} = {}) {
  vi.mocked(useStudents).mockReturnValue({
    students,
    loading,
    error,
  } as ReturnType<typeof useStudents>);
}

describe("Reports", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mockStudentsHook();

    vi.mocked(api.get).mockResolvedValue({
      data: new Uint8Array([1, 2, 3]),
    });

    vi.stubGlobal("URL", {
      createObjectURL: vi.fn().mockReturnValue("blob:mock-pdf"),
      revokeObjectURL: vi.fn(),
    });

    vi.spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("should render the page title and description", () => {
    render(<Reports />);

    expect(
      screen.getByRole("heading", { name: "Relatórios" })
    ).toBeInTheDocument();

    expect(
      screen.getByText(
        "Gere o relatório de evolução física de um aluno em PDF."
      )
    ).toBeInTheDocument();
  });

  it("should render the student selection", () => {
    render(<Reports />);

    expect(screen.getByLabelText("Aluno")).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "Selecione um aluno" })
    ).toBeInTheDocument();
  });

  it("should display only active students", () => {
    render(<Reports />);

    expect(
      screen.getByRole("option", { name: "João da Silva" })
    ).toBeInTheDocument();

    expect(
      screen.getByRole("option", { name: "Maria Oliveira" })
    ).toBeInTheDocument();

    expect(
      screen.queryByRole("option", { name: "Pedro Santos" })
    ).not.toBeInTheDocument();
  });

  it("should automatically select the first active student", async () => {
    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });
  });

  it("should use the student email when name is unavailable", () => {
    mockStudentsHook({
      students: [
        {
          id: "student-1",
          active: true,
          user: {
            name: "",
            email: "aluno@email.com",
          },
        },
      ],
    });

    render(<Reports />);

    expect(
      screen.getByRole("option", { name: "aluno@email.com" })
    ).toBeInTheDocument();
  });

  it("should use the student ID when name and email are unavailable", () => {
    mockStudentsHook({
      students: [
        {
          id: "student-1",
          active: true,
          user: {
            name: "",
            email: "",
          },
        },
      ],
    });

    render(<Reports />);

    expect(
      screen.getByRole("option", { name: "student-1" })
    ).toBeInTheDocument();
  });

  it("should disable the select while students are loading", () => {
    mockStudentsHook({ loading: true });

    render(<Reports />);

    expect(screen.getByLabelText("Aluno")).toBeDisabled();
  });

  it("should display the students loading error", () => {
    mockStudentsHook({
      error: "Não foi possível carregar os alunos.",
    });

    render(<Reports />);

    expect(
      screen.getByRole("alert", {
        name: "",
      })
    ).toHaveTextContent("Não foi possível carregar os alunos.");
  });

  it("should display a message when there are no active students", () => {
    mockStudentsHook({
      students: [
        {
          id: "student-3",
          active: false,
          user: {
            name: "Pedro Santos",
            email: "pedro@email.com",
          },
        },
      ],
    });

    render(<Reports />);

    expect(
      screen.getByText(
        "Cadastre um aluno ativo para gerar relatórios."
      )
    ).toBeInTheDocument();
  });

  it("should not display the empty students message while loading", () => {
    mockStudentsHook({
      students: [],
      loading: true,
    });

    render(<Reports />);

    expect(
      screen.queryByText(
        "Cadastre um aluno ativo para gerar relatórios."
      )
    ).not.toBeInTheDocument();
  });

  it("should not display the empty students message when there is an error", () => {
    mockStudentsHook({
      students: [],
      error: "Erro ao carregar alunos.",
    });

    render(<Reports />);

    expect(
      screen.queryByText(
        "Cadastre um aluno ativo para gerar relatórios."
      )
    ).not.toBeInTheDocument();
  });

  it("should render the report information", () => {
    render(<Reports />);

    expect(
      screen.getByText(
        "O PDF reúne avaliações, medidas corporais e frequência do aluno."
      )
    ).toBeInTheDocument();
  });

  it("should disable the download button when no student is selected", () => {
    mockStudentsHook({
      students: [],
    });

    render(<Reports />);

    expect(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    ).toBeDisabled();
  });

  it("should generate and download the PDF successfully", async () => {
    render(<Reports />);

    const button = screen.getByRole("button", {
      name: "Baixar relatório PDF",
    });

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    fireEvent.click(button);

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/reports/student/student-1",
        { responseType: "blob" }
      );
    });

    expect(
      await screen.findByRole("status")
    ).toHaveTextContent(
      "Relatório gerado e baixado com sucesso."
    );

    expect(URL.createObjectURL).toHaveBeenCalled();

    expect(
      HTMLAnchorElement.prototype.click
    ).toHaveBeenCalled();
  });

  it("should normalize the student name in the downloaded file name", async () => {
    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    const appendChildSpy = vi.spyOn(
      document.body,
      "appendChild"
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    );

    await screen.findByRole("status");

    const anchor = appendChildSpy.mock.calls
      .map(([element]) => element)
      .find(
        (element): element is HTMLAnchorElement =>
          element instanceof HTMLAnchorElement
      );

    expect(anchor?.download).toBe("relatorio-joao-da-silva.pdf");
  });

  it("should encode the student ID in the API request", async () => {
    mockStudentsHook({
      students: [
        {
          id: "student / 123",
          active: true,
          user: {
            name: "Aluno",
            email: "aluno@email.com",
          },
        },
      ],
    });

    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student / 123");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    );

    await waitFor(() => {
      expect(api.get).toHaveBeenCalledWith(
        "/reports/student/student%20%2F%20123",
        { responseType: "blob" }
      );
    });
  });

  it("should display an error when the API request fails", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Falha ao gerar relatório.")
    );

    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    );

    expect(
      await screen.findByRole("alert", {
        name: "",
      })
    ).toHaveTextContent("Falha ao gerar relatório.");
  });

  it("should display an error when the generated PDF is empty", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: new Uint8Array([]),
    });

    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    );

    expect(
      await screen.findByRole("alert", {
        name: "",
      })
    ).toHaveTextContent("O servidor retornou um relatório vazio.");
  });

  it("should display the generic error when the request fails with a non-Error value", async () => {
    vi.mocked(api.get).mockRejectedValueOnce("erro inesperado");

    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    );

    expect(
      await screen.findByRole("alert", {
        name: "",
      })
    ).toHaveTextContent("Não foi possível gerar o relatório.");
  });

  it("should allow changing the selected student", async () => {
    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    fireEvent.change(screen.getByLabelText("Aluno"), {
      target: { value: "student-2" },
    });

    expect(screen.getByLabelText("Aluno")).toHaveValue("student-2");
  });

  it("should show the downloading state while the request is pending", async () => {
    let resolveRequest!: (value: { data: Uint8Array }) => void;

    vi.mocked(api.get).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveRequest = resolve;
      }) as ReturnType<typeof api.get>
    );

    render(<Reports />);

    await waitFor(() => {
      expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Baixar relatório PDF" })
    );

    expect(
      screen.getByRole("button", { name: "Gerando relatório..." })
    ).toBeDisabled();

    resolveRequest({ data: new Uint8Array([1, 2, 3]) });

    await screen.findByRole("status");
  });



it("should revoke the object URL after downloading the PDF", async () => {
  render(<Reports />);

  await waitFor(() => {
    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Baixar relatório PDF" })
  );

  await screen.findByRole("status");

  expect(URL.createObjectURL).toHaveBeenCalled();
  expect(URL.revokeObjectURL).not.toHaveBeenCalled();

  await waitFor(
    () => {
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:mock-pdf");
    },
    { timeout: 2000 }
  );
});

it("should clear the success message when changing the selected student", async () => {
  render(<Reports />);

  await waitFor(() => {
    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Baixar relatório PDF" })
  );

  expect(await screen.findByRole("status")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-2" },
  });

  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("should clear the error message when changing the selected student", async () => {
  vi.mocked(api.get).mockRejectedValueOnce(
    new Error("Falha ao gerar relatório.")
  );

  render(<Reports />);

  await waitFor(() => {
    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Baixar relatório PDF" })
  );

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Falha ao gerar relatório."
  );

  fireEvent.change(screen.getByLabelText("Aluno"), {
    target: { value: "student-2" },
  });

  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("should disable the download button while students are loading", () => {
  mockStudentsHook({
    students: [],
    loading: true,
  });

  render(<Reports />);

  expect(
    screen.getByRole("button", { name: "Baixar relatório PDF" })
  ).toBeDisabled();
});

it("should automatically select the first active student when students finish loading", async () => {
  mockStudentsHook({
    students: [],
    loading: true,
  });

  const { rerender } = render(<Reports />);

  expect(screen.getByLabelText("Aluno")).toHaveValue("");

  mockStudentsHook({
    students: mockStudents,
    loading: false,
  });

  rerender(<Reports />);

  await waitFor(() => {
    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
  });
});

it("should use the default name when the student has no name", async () => {
  mockStudentsHook({
    students: [
      {
        id: "student-1",
        active: true,
        user: {
          name: "",
          email: "aluno@email.com",
        },
      },
    ],
  });

  const appendChildSpy = vi.spyOn(document.body, "appendChild");

  render(<Reports />);

  await waitFor(() => {
    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Baixar relatório PDF" })
  );

  await screen.findByRole("status");

  const anchor = appendChildSpy.mock.calls
    .map(([element]) => element)
    .find(
      (element): element is HTMLAnchorElement =>
        element instanceof HTMLAnchorElement
    );

  expect(anchor?.download).toBe("relatorio-aluno.pdf");
});

it("should use the default file name when normalization produces an empty string", async () => {
  mockStudentsHook({
    students: [
      {
        id: "student-1",
        active: true,
        user: {
          name: "!!!",
          email: "aluno@email.com",
        },
      },
    ],
  });

  const appendChildSpy = vi.spyOn(document.body, "appendChild");

  render(<Reports />);

  await waitFor(() => {
    expect(screen.getByLabelText("Aluno")).toHaveValue("student-1");
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Baixar relatório PDF" })
  );

  await screen.findByRole("status");

  const anchor = appendChildSpy.mock.calls
    .map(([element]) => element)
    .find(
      (element): element is HTMLAnchorElement =>
        element instanceof HTMLAnchorElement
    );

  expect(anchor?.download).toBe("relatorio-aluno.pdf");
});


});
