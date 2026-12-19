import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api } from "../services/api";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";

type Session = {
  id: string;
  scheduledAt: string;
  startedAt: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  completedAt: string | null;
  notes: string | null;
  results: unknown;
};

type Props = { workoutId: string; allowScheduling?: boolean };

const statusLabels = {
  SCHEDULED: "Agendada",
  COMPLETED: "Concluída",
  CANCELLED: "Cancelada",
};

export default function WorkoutSessions({ workoutId, allowScheduling = false }: Props) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [scheduledAt, setScheduledAt] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);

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

  async function complete(sessionId: string) {
    setCompletingId(sessionId);
    try {
      await api.patch(`/workout-sessions/${sessionId}/complete`, {
        results: { completed: true },
      });
      showSuccess("Treino registrado como concluído.");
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
          <label className="text-xs text-slate-400">
            Data e horário
            <input required type="datetime-local" value={scheduledAt}
              onChange={(event) => setScheduledAt(event.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
          </label>
          <label className="text-xs text-slate-400">
            Observações do agendamento
            <input maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)}
              placeholder="Opcional"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
          </label>
          <button disabled={saving || !scheduledAt} className="self-end rounded-lg bg-sky-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
            {saving ? "Agendando..." : "Agendar"}
          </button>
        </form>
      )}
      {loading ? <p className="mt-3 text-sm text-slate-500">Carregando sessões...</p> :
        sessions.length === 0 ? <p className="mt-3 text-sm text-slate-500">Nenhuma sessão agendada.</p> :
        <ul className="mt-3 space-y-2">
          {sessions.map((session) => (
            <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-950 p-3">
              <div>
                <p className="text-sm text-slate-200">{new Date(session.scheduledAt).toLocaleString("pt-BR")}</p>
                <p className={`mt-1 text-xs ${session.status === "COMPLETED" ? "text-emerald-300" : session.status === "CANCELLED" ? "text-slate-500" : "text-amber-300"}`}>
                  {statusLabels[session.status]}
                </p>
                {session.notes && <p className="mt-1 text-xs text-slate-400">{session.notes}</p>}
              </div>
              {session.status === "SCHEDULED" && !session.startedAt && (
                <button type="button" onClick={() => void start(session.id)} disabled={startingId === session.id}
                  className="rounded-lg border border-sky-500/40 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-500/10 disabled:opacity-50">
                  {startingId === session.id ? "Iniciando..." : "Iniciar treino"}
                </button>
              )}
              {session.startedAt && (
                <p className="text-xs text-slate-400">Iniciado em {new Date(session.startedAt).toLocaleString("pt-BR")}</p>
              )}
              {session.status === "SCHEDULED" && session.startedAt && (
                <button type="button" onClick={() => void complete(session.id)} disabled={completingId === session.id}
                  className="rounded-lg border border-emerald-500/40 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/10 disabled:opacity-50">
                  {completingId === session.id ? "Salvando..." : "Concluir treino"}
                </button>
              )}
            </li>
          ))}
        </ul>}
    </section>
  );
}
