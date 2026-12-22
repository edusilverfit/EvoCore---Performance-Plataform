import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach,
} from "vitest";
import {
  render,
  screen,
  fireEvent,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import Students from "./index";
import { useStudents } from "../../hooks/useStudents";
import { api } from "../../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

vi.mock("../../components/sidebar", () => ({
  default: () => <aside>Sidebar</aside>,
}));

vi.mock("../../components/NewStudentModal", () => ({
  default: ({
    onClose,
    onSuccess,
  }: {
    onClose: () => void;
    onSuccess: (student: any) => Promise<void>;
  }) => (
    <div data-testid="new-student-modal">
      <button onClick={onClose}>Fechar novo aluno</button>
      <button
        onClick={() =>
          onSuccess({
            id: "student-3",
            active: true,
            phone: "11999999999",
            user: {
              name: "Novo Aluno",
              email: "novo@email.com",
            },
          })
        }
      >
        Criar aluno
      </button>
    </div>
  ),
}));

vi.mock("../../components/EditStudentModal", () => ({
  default: ({
    student,
    onClose,
    onSuccess,
  }: {
    student: any;
    onClose: () => void;
    onSuccess: () => Promise<void>;
  }) => (
    <div data-testid="edit-student-modal">
      <span>{student.user?.name}</span>
      <button onClick={onClose}>Fechar edição</button>
      <button onClick={onSuccess}>Salvar edição</button>
    </div>
  ),
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: {
    delete: vi.fn(),
  },
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

const studentsMock = [
  {
    id: "student-1",
    active: true,
    phone: "11911111111",
    user: {
      name: "João Silva",
      email: "joao@email.com",
    },
  },
  {
    id: "student-2",
    active: false,
    phone: "11922222222",
    user: {
      name: "Maria Oliveira",
      email: "maria@email.com",
    },
  },
];

let studentsState: any[];

const setStudentsMock = vi.fn((updater: any) => {
  studentsState =
    typeof updater === "function"
      ? updater(studentsState)
      : updater;
});

const reloadMock = vi.fn();

function setup({
  students = studentsMock,
  loading = false,
}: {
  students?: any[];
  loading?: boolean;
} = {}) {
  studentsState = [...students];

  vi.mocked(useStudents).mockReturnValue({
    students: studentsState,
    setStudents: setStudentsMock,
    loading,
    reload: reloadMock,
  } as any);

  return render(
    <MemoryRouter>
      <Students />
    </MemoryRouter>
  );
}

describe("Students", () => {
  it("filters students by status and accent-insensitive search", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Buscar aluno"), { target: { value: "joao" } });
    expect(screen.getByText("João Silva")).toBeInTheDocument();
    expect(screen.queryByText("Maria Oliveira")).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Filtrar por status"), { target: { value: "inactive" } });
    expect(screen.getByText("Nenhum aluno corresponde aos filtros.")).toBeInTheDocument();
  });

  it("sorts students by name", () => {
    setup();
    fireEvent.change(screen.getByLabelText("Ordenar"), { target: { value: "desc" } });
    const rows = screen.getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Maria Oliveira");
    expect(rows[2]).toHaveTextContent("João Silva");
  });
  beforeEach(() => {
    vi.clearAllMocks();

    vi.mocked(api.delete).mockResolvedValue({});

    vi.mocked(getErrorMessage).mockReturnValue(
      "Não foi possível excluir o aluno."
    );

    vi.stubGlobal(
      "confirm",
      vi.fn().mockReturnValue(true)
      );

});

afterEach(() => {
vi.restoreAllMocks();
vi.unstubAllGlobals();
});

it("should render the sidebar", () => {
setup();

expect(screen.getByText("Sidebar")).toBeInTheDocument();

});

it("should render the page title and description", () => {
setup();

expect(
  screen.getByRole("heading", { name: "Alunos" })
).toBeInTheDocument();

expect(
  screen.getByText("Gerenciamento de alunos")
).toBeInTheDocument();

});

it("should render the new student button", () => {
setup();

expect(
  screen.getByRole("button", { name: "+ Novo Aluno" })
).toBeInTheDocument();

});

it("should display the loading message", () => {
setup({ loading: true });

expect(screen.getByText("Carregando...")).toBeInTheDocument();

expect(screen.queryByRole("table")).not.toBeInTheDocument();

});

it("should display the students table", () => {
setup();

expect(screen.getByRole("table")).toBeInTheDocument();

expect(screen.getByText("Nome")).toBeInTheDocument();
expect(screen.getByText("Email")).toBeInTheDocument();
expect(screen.getByText("Telefone")).toBeInTheDocument();
expect(screen.getByText("Status")).toBeInTheDocument();
expect(screen.getByText("Ações")).toBeInTheDocument();

});

it("should display student information", () => {
setup();

expect(screen.getByText("João Silva")).toBeInTheDocument();
expect(screen.getByText("joao@email.com")).toBeInTheDocument();
expect(screen.getByText("11911111111")).toBeInTheDocument();

expect(screen.getByText("Maria Oliveira")).toBeInTheDocument();
expect(screen.getByText("maria@email.com")).toBeInTheDocument();

});

it("should display the active student status", () => {
setup();

expect(screen.getByText("ATIVO")).toBeInTheDocument();

});

it("should display the inactive student status", () => {
setup();

expect(screen.getByText("INATIVO")).toBeInTheDocument();

});

it("should filter students by name", () => {
setup();

fireEvent.change(
  screen.getByPlaceholderText("Buscar aluno..."),
  { target: { value: "joão" } }
);

expect(screen.getByText("João Silva")).toBeInTheDocument();
expect(screen.queryByText("Maria Oliveira")).not.toBeInTheDocument();

});

it("should filter students by email", () => {
setup();

fireEvent.change(
  screen.getByPlaceholderText("Buscar aluno..."),
  { target: { value: "maria@email" } }
);

expect(screen.getByText("Maria Oliveira")).toBeInTheDocument();
expect(screen.queryByText("João Silva")).not.toBeInTheDocument();

});

it("should search without case sensitivity", () => {
setup();

fireEvent.change(
  screen.getByPlaceholderText("Buscar aluno..."),
  { target: { value: "JOÃO" } }
);

expect(screen.getByText("João Silva")).toBeInTheDocument();
expect(screen.queryByText("Maria Oliveira")).not.toBeInTheDocument();

});

it("should display all students when the search is empty", () => {
setup();

const searchInput = screen.getByPlaceholderText("Buscar aluno...");

fireEvent.change(searchInput, {
  target: { value: "João" },
});

fireEvent.change(searchInput, {
  target: { value: "" },
});

expect(screen.getByText("João Silva")).toBeInTheDocument();
expect(screen.getByText("Maria Oliveira")).toBeInTheDocument();

});

it("should display the student profile link", () => {
setup();

const profileLink = screen.getAllByRole("link", {
  name: "Perfil",
})[0];

expect(profileLink).toHaveAttribute(
  "href",
  "/students/student-1"
);

});

it("should open the new student modal", () => {
setup();

fireEvent.click(
  screen.getByRole("button", { name: "+ Novo Aluno" })
);

expect(
  screen.getByTestId("new-student-modal")
).toBeInTheDocument();

});

it("should close the new student modal", () => {
setup();

fireEvent.click(
  screen.getByRole("button", { name: "+ Novo Aluno" })
);

fireEvent.click(
  screen.getByRole("button", { name: "Fechar novo aluno" })
);

expect(
  screen.queryByTestId("new-student-modal")
).not.toBeInTheDocument();

});

it("should add a new student and reload the list", async () => {
setup();

fireEvent.click(
  screen.getByRole("button", { name: "+ Novo Aluno" })
);

fireEvent.click(
  screen.getByRole("button", { name: "Criar aluno" })
);

await waitFor(() => {
  expect(setStudentsMock).toHaveBeenCalled();

  expect(reloadMock).toHaveBeenCalled();

  expect(
    screen.queryByTestId("new-student-modal")
  ).not.toBeInTheDocument();
});

expect(studentsState).toHaveLength(3);
expect(studentsState[2].user.name).toBe("Novo Aluno");

});

it("should open the edit student modal", () => {
  setup();

  const editButtons = screen.getAllByRole("button", {
    name: "Editar",
  });

  fireEvent.click(editButtons[0]);

  const modal = screen.getByTestId("edit-student-modal");

  expect(modal).toBeInTheDocument();
  expect(modal).toHaveTextContent("João Silva");
});

it("should close the edit student modal", () => {
setup();

fireEvent.click(
  screen.getAllByRole("button", { name: "Editar" })[0]
);

fireEvent.click(
  screen.getByRole("button", { name: "Fechar edição" })
);

expect(
  screen.queryByTestId("edit-student-modal")
).not.toBeInTheDocument();

});

it("should reload the list after editing a student", async () => {
setup();

fireEvent.click(
  screen.getAllByRole("button", { name: "Editar" })[0]
);

fireEvent.click(
  screen.getByRole("button", { name: "Salvar edição" })
);

await waitFor(() => {
  expect(reloadMock).toHaveBeenCalled();

  expect(
    screen.queryByTestId("edit-student-modal")
  ).not.toBeInTheDocument();
});

});

it("should ask for confirmation before deleting a student", () => {
setup();

fireEvent.click(
  screen.getAllByRole("button", { name: "Excluir" })[0]
);

expect(confirm).toHaveBeenCalledWith(
  "Deseja realmente excluir este aluno?"
);

});

it("should not delete the student when confirmation is denied", () => {
vi.mocked(confirm).mockReturnValue(false);

setup();

fireEvent.click(
  screen.getAllByRole("button", { name: "Excluir" })[0]
);

expect(api.delete).not.toHaveBeenCalled();
expect(setStudentsMock).not.toHaveBeenCalled();

});

it("should delete the student successfully", async () => {
setup();

fireEvent.click(
  screen.getAllByRole("button", { name: "Excluir" })[0]
);

await waitFor(() => {
  expect(api.delete).toHaveBeenCalledWith(
    "/students/student-1"
  );
});

expect(setStudentsMock).toHaveBeenCalled();

const updater = setStudentsMock.mock.calls[0][0];
const result = updater(studentsMock);

expect(result).toHaveLength(1);
expect(result[0].id).toBe("student-2");

expect(showSuccess).toHaveBeenCalledWith(
  "Aluno excluído com sucesso."
);

});

it("should display an error when student deletion fails", async () => {
vi.mocked(api.delete).mockRejectedValueOnce(
new Error("Erro no servidor.")
);

setup();

fireEvent.click(
  screen.getAllByRole("button", { name: "Excluir" })[0]
);

await waitFor(() => {
  expect(getErrorMessage).toHaveBeenCalledWith(
    expect.any(Error),
    "Não foi possível excluir o aluno."
  );

  expect(showError).toHaveBeenCalledWith(
    "Não foi possível excluir o aluno."
  );
});

expect(showSuccess).not.toHaveBeenCalled();

});
});
