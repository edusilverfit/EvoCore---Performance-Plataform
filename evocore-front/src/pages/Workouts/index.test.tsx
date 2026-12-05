import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Workouts from "./index";

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  delete: vi.fn(),
  useStudents: vi.fn(),
  useInstructors: vi.fn(),
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

vi.mock("../../services/api", () => ({
  api: {
    get: mocks.get,
    post: mocks.post,
    delete: mocks.delete,
  },
}));

vi.mock("../../hooks/useStudents", () => ({
  useStudents: mocks.useStudents,
}));

vi.mock("../../hooks/useInstructors", () => ({
  useInstructors: mocks.useInstructors,
}));

vi.mock("../../components/ManagementLayout", () => ({
  default: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  showError: mocks.showError,
  showSuccess: mocks.showSuccess,
}));

describe("Workouts", () => {
  beforeEach(() => {
    mocks.get.mockResolvedValue({ data: { data: [] } });
    mocks.post.mockResolvedValue({
      data: {
        data: {
          id: "workout-1",
          name: "Treino Hyrox",
          category: "HYROX",
          studentId: "student-1",
          instructorId: "instructor-1",
        },
      },
    });
    mocks.useStudents.mockReturnValue({
      students: [
        {
          id: "student-1",
          active: true,
          user: { name: "Ana" },
        },
      ],
      loading: false,
      error: "",
    });
    mocks.useInstructors.mockReturnValue({
      instructors: [{ id: "instructor-1", user: { name: "Rafa" } }],
      loading: false,
      error: "",
    });
  });

  it("saves the selected category and shows its label on the workout", async () => {
    render(<Workouts />);

    fireEvent.change(screen.getByLabelText("Nome do treino"), {
      target: { value: "Treino Hyrox" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Modalidade" }), {
      target: { value: "HYROX" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Aluno" }), {
      target: { value: "student-1" },
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Instrutor" }), {
      target: { value: "instructor-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Criar treino" }));

    await waitFor(() => {
      expect(mocks.post).toHaveBeenCalledWith(
        "/workouts",
        expect.objectContaining({ category: "HYROX" })
      );
    });
    expect(
      await screen.findByText("Hyrox", { selector: "span" })
    ).toBeInTheDocument();
  });

  it("offers the four workout categories", () => {
    render(<Workouts />);
    const categorySelect = screen.getByRole("combobox", { name: "Modalidade" });

    expect(categorySelect).toHaveTextContent("Musculação");
    expect(categorySelect).toHaveTextContent("Corrida");
    expect(categorySelect).toHaveTextContent("CrossFit");
    expect(categorySelect).toHaveTextContent("Hyrox");
  });
});
