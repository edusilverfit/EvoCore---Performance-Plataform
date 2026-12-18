import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import WorkoutExercises from "./WorkoutExercises";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));
vi.mock("../utils/toast", () => ({
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

describe("WorkoutExercises", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockImplementation(async (url) => ({
      data: { data: url === "/exercise-library" ? [] : [] },
    }) as never);
  });

  it("loads the exercise list when the manager is expanded", async () => {
    render(<WorkoutExercises workoutId="workout-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Gerenciar exercícios/ }));
    expect(await screen.findByText("Nenhum exercício cadastrado neste treino.")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/exercises/workout/workout-1");
    expect(api.get).toHaveBeenCalledWith("/exercise-library");
  });

  it("creates an exercise with the selected prescription parameters", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: {
        id: "exercise-1",
        workoutId: "workout-1",
        exerciseName: "Supino reto",
        sets: 4,
        repetitions: 10,
        restSeconds: 90,
        weight: 40,
        executionNotes: null,
        exerciseOrder: 1,
      } },
    });

    render(<WorkoutExercises workoutId="workout-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Gerenciar exercícios/ }));
    await screen.findByText("Nenhum exercício cadastrado neste treino.");
    fireEvent.change(screen.getByLabelText("Exercício"), { target: { value: "Supino reto" } });
    fireEvent.change(screen.getByLabelText("Séries"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Repetições"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Descanso (segundos)"), { target: { value: "90" } });
    fireEvent.change(screen.getByLabelText("Carga (kg)"), { target: { value: "40" } });
    fireEvent.click(screen.getByRole("button", { name: "Adicionar exercício" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/exercises", expect.objectContaining({
        workoutId: "workout-1",
        exerciseName: "Supino reto",
        sets: 4,
        repetitions: 10,
        restSeconds: 90,
        weight: 40,
      }));
    });
    expect(await screen.findByText("1. Supino reto")).toBeInTheDocument();
  });
});
