import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ExerciseLibrary from "./index";
import { api } from "../../services/api";

vi.mock("../../components/ManagementLayout", () => ({
  default: ({ children, title }: { children: React.ReactNode; title: string }) => (
    <main><h1>{title}</h1>{children}</main>
  ),
}));

vi.mock("../../services/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

vi.mock("../../utils/toast", () => ({
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

describe("ExerciseLibrary page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data: { data: [] } });
  });

  it("loads and displays the exercise catalog", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { data: [{
        id: "item-1",
        name: "Supino reto",
        muscleGroup: "Peitoral",
        equipment: "Barra",
        description: "Exercício composto",
        instructions: null,
        imageUrl: null,
        videoUrl: null,
      }] },
    });

    render(<ExerciseLibrary />);

    expect(await screen.findByText("Supino reto")).toBeInTheDocument();
    expect(screen.getByText("Peitoral · Barra")).toBeInTheDocument();
  });

  it("creates a new library entry", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: {
        id: "item-2",
        name: "Agachamento",
        muscleGroup: "Quadríceps",
        equipment: null,
        description: null,
        instructions: null,
        imageUrl: null,
        videoUrl: null,
      } },
    });

    render(<ExerciseLibrary />);
    fireEvent.change(screen.getByLabelText("Nome"), { target: { value: "Agachamento" } });
    fireEvent.change(screen.getByLabelText("Grupo muscular"), { target: { value: "Quadríceps" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar à biblioteca" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/exercise-library", expect.objectContaining({
        name: "Agachamento",
        muscleGroup: "Quadríceps",
      }));
    });
    expect(await screen.findByText("Agachamento")).toBeInTheDocument();
  });

  it("deactivates an item after confirmation", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { data: [{
        id: "item-1",
        name: "Supino reto",
        muscleGroup: "Peitoral",
        equipment: null,
        description: null,
        instructions: null,
        imageUrl: null,
        videoUrl: null,
      }] },
    });
    vi.spyOn(window, "confirm").mockReturnValue(true);

    render(<ExerciseLibrary />);
    const remove = await screen.findByRole("button", { name: "Remover Supino reto" });
    fireEvent.click(remove);

    await waitFor(() => {
      expect(api.delete).toHaveBeenCalledWith("/exercise-library/item-1");
    });
    expect(screen.queryByText("Supino reto")).not.toBeInTheDocument();
  });
});
