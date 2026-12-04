import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Students from "./index";

const { useStudentsMock, setStudentsMock, reloadMock } = vi.hoisted(() => ({
  useStudentsMock: vi.fn(),
  setStudentsMock: vi.fn(),
  reloadMock: vi.fn(),
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: useStudentsMock,
}));

vi.mock("../../components/sidebar", () => ({
  default: () => <nav aria-label="Sidebar" />,
}));

vi.mock("../../components/NewStudentModal", () => ({
  default: () => <div>New student modal</div>,
}));

vi.mock("../../components/EditStudentModal", () => ({
  default: () => <div>Edit student modal</div>,
}));

vi.mock("react-router-dom", () => ({
  Link: ({
    to,
    children,
  }: {
    to: string;
    children: React.ReactNode;
  }) => <a href={to}>{children}</a>,
}));

describe("Students", () => {
  beforeEach(() => {
    useStudentsMock.mockReturnValue({
      students: [
        {
          id: "student-1",
          phone: "555-0101",
          active: true,
          user: { name: "Ana Silva", email: "ana@example.test" },
        },
        {
          id: "student-2",
          phone: "555-0102",
          active: false,
          user: { name: "Bruno Costa", email: "bruno@example.test" },
        },
      ],
      setStudents: setStudentsMock,
      loading: false,
      reload: reloadMock,
    });
  });

  it("renders students and filters the list by name or email", () => {
    render(<Students />);

    expect(screen.getByText("Ana Silva")).toBeInTheDocument();
    expect(screen.getByText("Bruno Costa")).toBeInTheDocument();
    expect(screen.getByText("ATIVO")).toBeInTheDocument();
    expect(screen.getByText("INATIVO")).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Buscar aluno..."), {
      target: { value: "bruno@example.test" },
    });

    expect(screen.getByText("Bruno Costa")).toBeInTheDocument();
    expect(screen.queryByText("Ana Silva")).not.toBeInTheDocument();
  });

  it("shows a loading message while students load", () => {
    useStudentsMock.mockReturnValue({
      students: [],
      setStudents: setStudentsMock,
      loading: true,
      reload: reloadMock,
    });

    render(<Students />);

    expect(screen.getByText("Carregando...")).toBeInTheDocument();
  });
});
