import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WorkoutSessions from "./WorkoutSessions";
import { api } from "../services/api";

vi.mock("../services/api", () => ({ api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
vi.mock("../utils/toast", () => ({
  getErrorMessage: (_error: unknown, fallback: string) => fallback,
  showError: vi.fn(),
  showSuccess: vi.fn(),
}));

const prescription = [{ id: "e1", exerciseName: "Agachamento", sets: 1, repetitions: 10, restSeconds: 60, weight: "20", executionNotes: null }];

describe("WorkoutSessions", () => {
  beforeEach(() => vi.resetAllMocks());

  it("starts a session and records completed sets", async () => {
    let session = {
      id: "s1", scheduledAt: "2026-06-10T12:00:00Z", startedAt: null as string | null,
      status: "SCHEDULED", completedAt: null as string | null, notes: null,
      results: null as unknown, prescriptionSnapshot: prescription,
    };
    vi.mocked(api.get).mockImplementation(async () => ({ data: { data: [session] } } as never));
    vi.mocked(api.patch).mockImplementation(async (url, body) => {
      if (url === "/workout-sessions/s1/start") session = { ...session, startedAt: "2026-06-10T12:00:00Z" };
      if (url === "/workout-sessions/s1/complete") session = { ...session, status: "COMPLETED", results: (body as { results: unknown }).results };
      return {} as never;
    });
    render(<WorkoutSessions workoutId="w1" />);
    fireEvent.click(await screen.findByRole("button", { name: "Iniciar treino" }));
    fireEvent.change(await screen.findByLabelText("Carga (kg)"), { target: { value: "25" } });
    fireEvent.click(screen.getByLabelText("Série concluída"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar resultados e concluir" }));
    await screen.findByText("Resumo e evolução da sessão");
    expect(api.patch).toHaveBeenCalledWith("/workout-sessions/s1/complete", {
      results: { exercises: [{ exerciseId: "e1", exerciseName: "Agachamento", sets: [
        { setNumber: 1, repsCompleted: 10, loadKg: 25, restSeconds: 60, rpe: undefined, completed: true },
      ] }] },
    });
    expect(screen.getByText(/carga máxima 25 kg/)).toBeInTheDocument();
  });

  it("schedules a session when scheduling is enabled", async () => {
    vi.mocked(api.get).mockResolvedValue({ data: { data: [] } } as never);
    vi.mocked(api.post).mockResolvedValue({} as never);
    render(<WorkoutSessions workoutId="w1" allowScheduling />);
    fireEvent.change(screen.getByLabelText("Data e horário"), { target: { value: "2026-06-10T09:30" } });
    fireEvent.change(screen.getByLabelText("Observações do agendamento"), { target: { value: "Manhã" } });
    fireEvent.click(screen.getByRole("button", { name: "Agendar" }));
    await waitFor(() => expect(api.post).toHaveBeenCalledWith("/workouts/w1/sessions", {
      scheduledAt: new Date("2026-06-10T09:30").toISOString(), notes: "Manhã",
    }));
  });
});
