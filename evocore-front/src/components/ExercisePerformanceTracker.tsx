import { useEffect, useState, type FormEvent } from "react";
import { Activity, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { api } from "../services/api";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";

type PerformanceRecord = {
  id: string;
  performedAt: string;
  setsCompleted: number;
  repetitionsCompleted: number;
  weight: number | null;
  perceivedExertion: number | null;
  notes: string | null;
};

export default function ExercisePerformanceTracker({ exerciseId }: { exerciseId: string }) {
  const [expanded, setExpanded] = useState(false);
  const [records, setRecords] = useState<PerformanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [setsCompleted, setSetsCompleted] = useState("3");
  const [repetitionsCompleted, setRepetitionsCompleted] = useState("12");
  const [weight, setWeight] = useState("");
  const [perceivedExertion, setPerceivedExertion] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    setLoading(true);
    api.get<{ data: PerformanceRecord[] }>(`/exercises/${exerciseId}/performance`)
      .then(({ data }) => {
        if (active) setRecords(Array.isArray(data.data) ? data.data : []);
      })
      .catch((error: unknown) => {
        if (active) showError(getErrorMessage(error, "Não foi possível carregar o histórico de desempenho."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [expanded, exerciseId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.post<{ data: PerformanceRecord }>(`/exercises/${exerciseId}/performance`, {
        setsCompleted: Number(setsCompleted),
        repetitionsCompleted: Number(repetitionsCompleted),
        weight: weight.trim() ? Number(weight) : undefined,
        perceivedExertion: perceivedExertion ? Number(perceivedExertion) : undefined,
        notes: notes.trim() || undefined,
      });
      setRecords((current) => [data.data, ...current]);
      setWeight("");
      setPerceivedExertion("");
      setNotes("");
      showSuccess("Desempenho registrado.");
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível registrar o desempenho."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3 border-t border-slate-800 pt-3">
      <button type="button" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}
        className="flex items-center gap-2 text-xs font-semibold text-emerald-300 hover:text-emerald-200">
        <Activity size={14} /> Registrar desempenho
        {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
      </button>
      {expanded && (
        <div className="mt-3 space-y-3">
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-2">
            <label className="text-[11px] text-slate-400">Séries concluídas
              <input required type="number" min="1" max="30" value={setsCompleted} onChange={(event) => setSetsCompleted(event.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
            </label>
            <label className="text-[11px] text-slate-400">Repetições concluídas
              <input required type="number" min="1" max="100" value={repetitionsCompleted} onChange={(event) => setRepetitionsCompleted(event.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
            </label>
            <label className="text-[11px] text-slate-400">Carga (kg)
              <input type="number" min="0" max="1000" step="0.5" value={weight} onChange={(event) => setWeight(event.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
            </label>
            <label className="text-[11px] text-slate-400">Esforço percebido (1–10)
              <input type="number" min="1" max="10" step="0.5" value={perceivedExertion} onChange={(event) => setPerceivedExertion(event.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
            </label>
            <label className="col-span-2 text-[11px] text-slate-400">Observações
              <input maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)}
                className="mt-1 w-full rounded-md border border-slate-700 bg-slate-950 p-2 text-sm text-white" />
            </label>
            <button type="submit" disabled={saving} className="col-span-2 inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50">
              <Plus size={14} /> {saving ? "Registrando..." : "Salvar desempenho"}
            </button>
          </form>
          <div>
            <h4 className="mb-2 text-xs font-semibold text-slate-300">Histórico recente</h4>
            {loading ? <p className="text-xs text-slate-500">Carregando histórico...</p> : records.length === 0 ? (
              <p className="text-xs text-slate-500">Ainda não há registros de desempenho.</p>
            ) : (
              <ul className="space-y-2">
                {records.map((record) => (
                  <li key={record.id} className="rounded-lg bg-slate-950 p-2 text-xs text-slate-400">
                    <div className="flex flex-wrap justify-between gap-2">
                      <span>{new Date(record.performedAt).toLocaleDateString("pt-BR")}</span>
                      <span className="text-emerald-300">{record.weight ?? "—"} kg</span>
                    </div>
                    <p className="mt-1">{record.setsCompleted} × {record.repetitionsCompleted} repetições{record.perceivedExertion ? ` · RPE ${record.perceivedExertion}` : ""}</p>
                    {record.notes && <p className="mt-1">{record.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
