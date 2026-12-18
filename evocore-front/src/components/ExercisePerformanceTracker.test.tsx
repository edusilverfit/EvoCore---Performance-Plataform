import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import ExercisePerformanceTracker from "./ExercisePerformanceTracker";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: { get: vi.fn(), post: vi.fn() },
}));
vi.mock("../utils/toast", () => ({
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

describe("ExercisePerformanceTracker", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.get).mockResolvedValue({ data: { data: [] } });
  });

  it("loads the performance history when expanded", async () => {
    vi.mocked(api.get).mockResolvedValueOnce({
      data: { data: [{
        id: "record-1",
        performedAt: "2026-12-17T12:00:00.000Z",
        setsCompleted: 3,
        repetitionsCompleted: 10,
        weight: 35,
        perceivedExertion: 8,
        notes: null,
      }] },
    });
    render(<ExercisePerformanceTracker exerciseId="exercise-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Registrar desempenho/ }));
    expect(await screen.findByText("3 × 10 repetições · RPE 8")).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith("/exercises/exercise-1/performance");
  });

  it("saves a new performance record", async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: { data: {
        id: "record-2",
        performedAt: "2026-12-17T12:00:00.000Z",
        setsCompleted: 4,
        repetitionsCompleted: 8,
        weight: 42.5,
        perceivedExertion: 9,
        notes: "Última série difícil",
      } },
    });
    render(<ExercisePerformanceTracker exerciseId="exercise-1" />);
    fireEvent.click(screen.getByRole("button", { name: /Registrar desempenho/ }));
    await screen.findByText("Ainda não há registros de desempenho.");
    fireEvent.change(screen.getByLabelText("Séries concluídas"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Repetições concluídas"), { target: { value: "8" } });
    fireEvent.change(screen.getByLabelText("Carga (kg)"), { target: { value: "42.5" } });
    fireEvent.change(screen.getByLabelText("Esforço percebido (1–10)"), { target: { value: "9" } });
    fireEvent.change(screen.getByLabelText("Observações"), { target: { value: "Última série difícil" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar desempenho" }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith("/exercises/exercise-1/performance", {
        setsCompleted: 4,
        repetitionsCompleted: 8,
        weight: 42.5,
        perceivedExertion: 9,
        notes: "Última série difícil",
      });
    });
    expect(await screen.findByText("4 × 8 repetições · RPE 9")).toBeInTheDocument();
  });
});
