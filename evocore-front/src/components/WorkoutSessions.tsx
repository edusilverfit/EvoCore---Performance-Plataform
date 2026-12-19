import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../services/api";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";

type PrescriptionExercise = {
  id: string;
  exerciseName: string;
  sets: number;
  repetitions: number;
  restSeconds: number;
  weight: string | null;
  executionNotes: string | null;
  intensity?: string | null;
  difficulty?: string | null;
};
type SessionSet = {
  setNumber: number;
  repsCompleted: number;
  loadKg: number;
  restSeconds: number;
  rpe: number | undefined;
  completed: boolean;
};
type SessionResults = { exercises: StoredExerciseResult[]; modalityResults?: Record<string, unknown> };
type StoredExerciseResult = { exerciseId: string; exerciseName: string; sets: SessionSet[] };
type ModalityConfig = { format?: string; durationMinutes?: number; rounds?: number; workSeconds?: number; restSeconds?: number; stations?: Array<{ name: string; order?: number; distanceMeters?: number; loadKg?: number; targetSeconds?: number }> };
type PrescriptionSnapshot = { modalityConfig?: ModalityConfig | null; exercises: PrescriptionExercise[] } | PrescriptionExercise[];
type Session = {
  id: string;
  scheduledAt: string;
  startedAt: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  completedAt: string | null;
  notes: string | null;
  results: unknown;
  prescriptionSnapshot: PrescriptionSnapshot;
};
type Props = { workoutId: string; allowScheduling?: boolean };

const statusLabels = { SCHEDULED: "Agendada", COMPLETED: "Concluída", CANCELLED: "Cancelada" };

function getPrescriptionExercises(session: Session): PrescriptionExercise[] {
  return Array.isArray(session.prescriptionSnapshot) ? session.prescriptionSnapshot : session.prescriptionSnapshot.exercises ?? [];
}

function getModalityConfig(session: Session): ModalityConfig | null {
  return Array.isArray(session.prescriptionSnapshot) ? null : session.prescriptionSnapshot.modalityConfig ?? null;
}

function createInitialResults(session: Session): SessionResults {
  return {
    exercises: getPrescriptionExercises(session).map((exercise) => ({
      exerciseId: exercise.id,
      exerciseName: exercise.exerciseName,
      sets: Array.from({ length: exercise.sets }, (_, index) => ({
        setNumber: index + 1,
        repsCompleted: exercise.repetitions,
        loadKg: Number(exercise.weight ?? 0),
        restSeconds: exercise.restSeconds,
        rpe: undefined,
        completed: false,
      })),
    })),
  };
}

export default function WorkoutSessions({ workoutId, allowScheduling = false }: Props) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduledAt, setScheduledAt] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [activeResults, setActiveResults] = useState<Record<string, SessionResults>>({});
  const [activeModalityResults, setActiveModalityResults] = useState<Record<string, Record<string, unknown>>>({});

  const loadSessions = useCallback(async () => {
    try {
      const response = await api.get<{ data: Session[] }>(`/workouts/${workoutId}/sessions`);
      setSessions(Array.isArray(response.data.data) ? response.data.data : []);
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível carregar as sessões."));
    } finally {
      setLoading(false);
    }
  }, [workoutId]);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  async function schedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post(`/workouts/${workoutId}/sessions`, {
        scheduledAt: new Date(scheduledAt).toISOString(),
        notes: notes.trim() || undefined,
      });
      setScheduledAt("");
      setNotes("");
      showSuccess("Sessão agendada com sucesso.");
      await loadSessions();
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível agendar a sessão."));
    } finally {
      setSaving(false);
    }
  }

  async function start(sessionId: string) {
    setStartingId(sessionId);
    try {
      await api.patch(`/workout-sessions/${sessionId}/start`);
      showSuccess("Treino iniciado.");
      await loadSessions();
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível iniciar a sessão."));
    } finally {
      setStartingId(null);
    }
  }

  function updateSet(session: Session, exerciseIndex: number, setIndex: number, patch: Partial<SessionSet>) {
    setActiveResults((current) => {
      const results = current[session.id] ?? createInitialResults(session);
      const exercises = results.exercises.map((exercise, index) => index === exerciseIndex
        ? { ...exercise, sets: exercise.sets.map((set, currentSet) => currentSet === setIndex ? { ...set, ...patch } : set) }
        : exercise);
      return { ...current, [session.id]: { exercises } };
    });
  }

  function getInitialModalityResults(session: Session): Record<string, unknown> {
    const config = getModalityConfig(session);
    if (config?.format === "AMRAP" || config?.format === "EMOM") return { roundsCompleted: 0, repsCompleted: 0 };
    if (config?.format === "FOR_TIME") return { completionTimeSeconds: 1, roundsCompleted: 0, repsCompleted: 0 };
    if (config?.format === "CIRCUIT" || config?.format === "HYROX") return {
      stationResults: (config.stations ?? []).map((station, index) => ({
        stationOrder: station.order ?? index + 1, completed: false,
        ...(config.format === "CIRCUIT" ? { durationSeconds: config.workSeconds ?? 0, repsCompleted: 0 } : {
          durationSeconds: station.targetSeconds ?? 0,
          ...(station.distanceMeters !== undefined ? { distanceMeters: station.distanceMeters } : {}),
          ...(station.loadKg !== undefined ? { loadKg: station.loadKg } : {}),
        }),
      })),
    };
    return {};
  }

  function updateModalityResult(session: Session, patch: Record<string, unknown>) {
    setActiveModalityResults((current) => ({
      ...current,
      [session.id]: { ...(current[session.id] ?? getInitialModalityResults(session)), ...patch },
    }));
  }

  function updateStationResult(session: Session, stationIndex: number, patch: Record<string, unknown>) {
    const current = activeModalityResults[session.id] ?? getInitialModalityResults(session);
    const stationResults = Array.isArray(current.stationResults) ? current.stationResults as Record<string, unknown>[] : [];
    updateModalityResult(session, { stationResults: stationResults.map((station, index) => index === stationIndex ? { ...station, ...patch } : station) });
  }

  async function complete(session: Session) {
    const results = activeResults[session.id] ?? createInitialResults(session);
    const modalityConfig = getModalityConfig(session);
    const modalityResults = activeModalityResults[session.id] ?? getInitialModalityResults(session);
    const hasModalityResults = Boolean(modalityConfig);
    setCompletingId(session.id);
    try {
      await api.patch(`/workout-sessions/${session.id}/complete`, { results: hasModalityResults ? { ...results, modalityResults } : results });
      showSuccess("Resultados registrados e treino concluído.");
      setActiveResults((current) => { const next = { ...current }; delete next[session.id]; return next; });
      setActiveModalityResults((current) => { const next = { ...current }; delete next[session.id]; return next; });
      await loadSessions();
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível concluir a sessão."));
    } finally {
      setCompletingId(null);
    }
  }

  return (
    <section className="mt-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
      <h4 className="font-semibold text-white">Agenda e histórico de sessões</h4>
      {allowScheduling && (
        <form onSubmit={schedule} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <label className="text-xs text-slate-400">Data e horário
            <input required type="datetime-local" value={scheduledAt} onChange={(event) => setScheduledAt(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
          </label>
          <label className="text-xs text-slate-400">Observações do agendamento
            <input maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Opcional"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
          </label>
          <button disabled={saving || !scheduledAt} className="self-end rounded-lg bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
            {saving ? "Agendando..." : "Agendar"}
          </button>
        </form>
      )}
      {loading ? <p className="mt-3 text-sm text-slate-500">Carregando sessões...</p> :
        sessions.length === 0 ? <p className="mt-3 text-sm text-slate-500">Nenhuma sessão agendada.</p> :
        <ul className="mt-3 space-y-3">
          {sessions.map((session) => {
            const results = activeResults[session.id] ?? createInitialResults(session);
            return (
              <li key={session.id} className="rounded-lg bg-slate-950 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-slate-200">{new Date(session.scheduledAt).toLocaleString("pt-BR")}</p>
                    <p className={`mt-1 text-xs ${session.status === "COMPLETED" ? "text-emerald-300" : session.status === "CANCELLED" ? "text-slate-500" : "text-amber-300"}`}>
                      {statusLabels[session.status]}
                    </p>
                    {session.notes && <p className="mt-1 text-xs text-slate-400">{session.notes}</p>}
                    {getModalityConfig(session) && <div className="mt-2 rounded-md border border-violet-500/20 bg-violet-500/5 p-2 text-xs text-violet-200">
                      <p className="font-semibold">Prescrição: {getModalityConfig(session)?.format}</p>
                      {getModalityConfig(session)?.durationMinutes && <p>Duração: {getModalityConfig(session)?.durationMinutes} min</p>}
                      {getModalityConfig(session)?.rounds && <p>Rounds: {getModalityConfig(session)?.rounds}</p>}
                      {getModalityConfig(session)?.stations?.map((station) => <p key={`${station.order}-${station.name}`}>{station.order}. {station.name}{station.distanceMeters ? ` · ${station.distanceMeters} m` : ""}{station.loadKg !== undefined ? ` · ${station.loadKg} kg` : ""}{station.targetSeconds ? ` · ${station.targetSeconds}s` : ""}</p>)}
                    </div>}
                    {session.startedAt && <p className="mt-1 text-xs text-slate-400">Iniciado em {new Date(session.startedAt).toLocaleString("pt-BR")}</p>}
                  </div>
                  {session.status === "SCHEDULED" && !session.startedAt && (
                    <button type="button" onClick={() => void start(session.id)} disabled={startingId === session.id}
                      className="rounded-lg border border-sky-500/40 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/10 disabled:opacity-50">
                      {startingId === session.id ? "Iniciando..." : "Iniciar treino"}
                    </button>
                  )}
                </div>
                {session.status === "COMPLETED" && (() => {
                  const stored = session.results as SessionResults | null;
                  const completedExercises = Array.isArray(stored?.exercises) ? stored.exercises : [];
                  if (completedExercises.length === 0) return <p className="mt-3 text-xs text-slate-500">Sessão concluída sem resultados detalhados.</p>;
                  return (
                    <div className="mt-3 space-y-2">
                      <h5 className="text-xs font-semibold text-slate-300">Resumo e evolução da sessão</h5>
                      {completedExercises.map((exercise) => {
                        const completedSets = exercise.sets.filter((set) => set.completed);
                        const peakLoad = completedSets.reduce((peak, set) => Math.max(peak, set.loadKg), 0);
                        const totalReps = completedSets.reduce((total, set) => total + set.repsCompleted, 0);
                        const previous = sessions
                          .filter((candidate) => candidate.status === "COMPLETED" && candidate.id !== session.id)
                          .filter((candidate) => new Date(candidate.completedAt ?? candidate.scheduledAt) < new Date(session.completedAt ?? session.scheduledAt))
                          .map((candidate) => (candidate.results as SessionResults | null)?.exercises?.find((item) => item.exerciseId === exercise.exerciseId))
                          .find((item) => item !== undefined);
                        const previousPeak = previous?.sets.filter((set) => set.completed).reduce((peak, set) => Math.max(peak, set.loadKg), 0);
                        const delta = previousPeak === undefined ? null : peakLoad - previousPeak;
                        return (
                          <div key={exercise.exerciseId} className="rounded-lg border border-slate-800 p-3 text-xs text-slate-400">
                            <p className="font-medium text-slate-200">{exercise.exerciseName}</p>
                            <p className="mt-1">{completedSets.length}/{exercise.sets.length} séries · {totalReps} repetições · carga máxima {peakLoad} kg</p>
                            {delta !== null && <p className={`mt-1 font-medium ${delta > 0 ? "text-emerald-300" : delta < 0 ? "text-amber-300" : "text-slate-400"}`}>
                              {delta > 0 ? `+${delta} kg` : delta < 0 ? `${delta} kg` : "Carga mantida"} em relação à sessão anterior
                            </p>}
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
                {session.status === "SCHEDULED" && session.startedAt && (
                  <div className="mt-4 space-y-4">
                    <h5 className="text-sm font-semibold text-white">Registrar resultados por exercício</h5>
                    {results.exercises.map((exercise, exerciseIndex) => (
                      <fieldset key={exercise.exerciseId} className="rounded-lg border border-slate-800 p-3">
                        <legend className="px-1 text-sm font-medium text-slate-200">{exercise.exerciseName}</legend>
                        <div className="space-y-3">
                          {exercise.sets.map((set, setIndex) => (
                            <div key={set.setNumber} className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                              <span className="col-span-2 self-center text-xs text-slate-400 sm:col-span-1">Série {set.setNumber}</span>
                              <label className="text-xs text-slate-400">Reps
                                <input type="number" min="0" max="1000" value={set.repsCompleted}
                                  onChange={(event) => updateSet(session, exerciseIndex, setIndex, { repsCompleted: Number(event.target.value) })}
                                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white" />
                              </label>
                              <label className="text-xs text-slate-400">Carga (kg)
                                <input type="number" min="0" max="2000" step="0.25" value={set.loadKg}
                                  onChange={(event) => updateSet(session, exerciseIndex, setIndex, { loadKg: Number(event.target.value) })}
                                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white" />
                              </label>
                              <label className="text-xs text-slate-400">Descanso (s)
                                <input type="number" min="0" max="3600" value={set.restSeconds}
                                  onChange={(event) => updateSet(session, exerciseIndex, setIndex, { restSeconds: Number(event.target.value) })}
                                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white" />
                              </label>
                              <label className="text-xs text-slate-400">RPE (1–10)
                                <input type="number" min="1" max="10" step="0.5" value={set.rpe ?? ""}
                                  onChange={(event) => updateSet(session, exerciseIndex, setIndex, { rpe: event.target.value === "" ? undefined : Number(event.target.value) })}
                                  className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-sm text-white" />
                              </label>
                              <label className="col-span-2 flex items-center gap-2 text-xs text-slate-300 sm:col-span-5">
                                <input type="checkbox" checked={set.completed}
                                  onChange={(event) => updateSet(session, exerciseIndex, setIndex, { completed: event.target.checked })} />
                                Série concluída
                              </label>
                            </div>
                          ))}
                        </div>
                        {getPrescriptionExercises(session).find((item) => item.id === exercise.exerciseId)?.intensity && <p className="mt-2 text-xs text-sky-300">Intensidade: {getPrescriptionExercises(session).find((item) => item.id === exercise.exerciseId)?.intensity}</p>}
                        {getPrescriptionExercises(session).find((item) => item.id === exercise.exerciseId)?.difficulty && <p className="mt-1 text-xs text-amber-300">Dificuldade: {getPrescriptionExercises(session).find((item) => item.id === exercise.exerciseId)?.difficulty}</p>}
                        {getPrescriptionExercises(session).find((item) => item.id === exercise.exerciseId)?.executionNotes && (
                          <p className="mt-2 text-xs text-slate-400">{getPrescriptionExercises(session).find((item) => item.id === exercise.exerciseId)?.executionNotes}</p>
                        )}
                      </fieldset>
                    ))}
                    {getModalityConfig(session)?.format === "AMRAP" || getModalityConfig(session)?.format === "EMOM" || getModalityConfig(session)?.format === "FOR_TIME" ? (() => {
                      const config = getModalityConfig(session)!;
                      const modality = activeModalityResults[session.id] ?? getInitialModalityResults(session);
                      return <fieldset className="rounded-lg border border-violet-500/30 p-3">
                        <legend className="px-1 text-sm font-semibold text-violet-200">Resultado do WOD · {config.format}</legend>
                        {config.format === "FOR_TIME" && <label className="mr-3 text-xs text-slate-400">Tempo total (segundos)<input type="number" min="1" max="86400" value={String(modality.completionTimeSeconds ?? 1)} onChange={(e) => updateModalityResult(session, { completionTimeSeconds: Number(e.target.value) })} className="mt-1 block rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label>}
                        <label className="mr-3 text-xs text-slate-400">Rounds concluídos<input type="number" min="0" max="10000" value={String(modality.roundsCompleted ?? 0)} onChange={(e) => updateModalityResult(session, { roundsCompleted: Number(e.target.value) })} className="mt-1 block rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label>
                        <label className="text-xs text-slate-400">Repetições adicionais<input type="number" min="0" max="100000" value={String(modality.repsCompleted ?? 0)} onChange={(e) => updateModalityResult(session, { repsCompleted: Number(e.target.value) })} className="mt-1 block rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label>
                      </fieldset>;
                    })() : null}
                    {(getModalityConfig(session)?.format === "CIRCUIT" || getModalityConfig(session)?.format === "HYROX") && (() => {
                      const config = getModalityConfig(session)!;
                      const modality = activeModalityResults[session.id] ?? getInitialModalityResults(session);
                      const stationResults = Array.isArray(modality.stationResults) ? modality.stationResults as Record<string, unknown>[] : [];
                      return <fieldset className="rounded-lg border border-violet-500/30 p-3">
                        <legend className="px-1 text-sm font-semibold text-violet-200">Resultado por estação</legend>
                        {stationResults.map((station, index) => <div key={index} className="mb-3 grid grid-cols-2 gap-2 rounded border border-slate-800 p-2 sm:grid-cols-4">
                          <label className="col-span-2 flex items-center gap-2 text-xs text-slate-300 sm:col-span-4"><input type="checkbox" checked={Boolean(station.completed)} onChange={(e) => updateStationResult(session, index, { completed: e.target.checked })} />{config.stations?.[index]?.name ?? `Estação ${index + 1}`} concluída</label>
                          <label className="text-xs text-slate-400">Tempo (s)<input type="number" min="0" max="86400" value={String(station.durationSeconds ?? 0)} onChange={(e) => updateStationResult(session, index, { durationSeconds: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label>
                          {config.format === "CIRCUIT" ? <label className="text-xs text-slate-400">Repetições<input type="number" min="0" max="100000" value={String(station.repsCompleted ?? 0)} onChange={(e) => updateStationResult(session, index, { repsCompleted: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label> : <>
                            <label className="text-xs text-slate-400">Distância (m)<input type="number" min="0" max="50000" value={String(station.distanceMeters ?? 0)} onChange={(e) => updateStationResult(session, index, { distanceMeters: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label>
                            <label className="text-xs text-slate-400">Carga (kg)<input type="number" min="0" max="1000" step="0.25" value={String(station.loadKg ?? 0)} onChange={(e) => updateStationResult(session, index, { loadKg: Number(e.target.value) })} className="mt-1 w-full rounded border border-slate-700 bg-slate-900 p-2 text-white" /></label>
                          </>}
                        </div>)}
                      </fieldset>;
                    })()}
                    <button type="button" onClick={() => void complete(session)} disabled={completingId === session.id}
                      className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
                      {completingId === session.id ? "Salvando resultados..." : "Salvar resultados e concluir"}
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>}
    </section>
  );
}
