import { useEffect, useState, type FormEvent } from "react";
import { ChevronDown, ChevronUp, Dumbbell, Plus, Trash2 } from "lucide-react";
import { api } from "../services/api";
import ExercisePerformanceTracker from "./ExercisePerformanceTracker";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";

type ExerciseRecord = {
  id: string;
  workoutId: string;
  exerciseName: string;
  sets: number;
  repetitions: number;
  restSeconds: number;
  weight: number | null;
  executionNotes: string | null;
  intensity?: string | null;
  difficulty?: string | null;
  exerciseOrder: number;
  libraryItem?: { id: string; name: string; muscleGroup: string } | null;
};

type ExerciseLibraryItem = { id: string; name: string; muscleGroup: string; equipment?: string | null };

type WorkoutExercisesProps = {
  workoutId: string;
};

export default function WorkoutExercises({ workoutId }: WorkoutExercisesProps) {
  const [expanded, setExpanded] = useState(false);
  const [exercises, setExercises] = useState<ExerciseRecord[]>([]);
  const [libraryItems, setLibraryItems] = useState<ExerciseLibraryItem[]>([]);
  const [libraryItemId, setLibraryItemId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [sets, setSets] = useState("3");
  const [repetitions, setRepetitions] = useState("12");
  const [restSeconds, setRestSeconds] = useState("60");
  const [weight, setWeight] = useState("");
  const [notes, setNotes] = useState("");
  const [intensity, setIntensity] = useState("");
  const [difficulty, setDifficulty] = useState("");

  useEffect(() => {
    if (!expanded) return;

    let active = true;
    setLoading(true);

    Promise.all([
      api.get<{ data: ExerciseRecord[] }>(`/exercises/workout/${workoutId}`),
      api.get<{ data: ExerciseLibraryItem[] }>("/exercise-library"),
    ])
      .then(([exerciseResponse, libraryResponse]) => {
        if (active) {
          setExercises(Array.isArray(exerciseResponse.data.data) ? exerciseResponse.data.data : []);
          setLibraryItems(Array.isArray(libraryResponse.data.data) ? libraryResponse.data.data : []);
        }
      })
      .catch((error: unknown) => {
        if (active) showError(getErrorMessage(error, "Não foi possível carregar os exercícios."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [expanded, workoutId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);

    try {
      const { data } = await api.post<{ data: ExerciseRecord }>("/exercises", {
        workoutId,
        exerciseName: name.trim(),
        libraryItemId: libraryItemId || undefined,
        sets: Number(sets),
        repetitions: Number(repetitions),
        restSeconds: Number(restSeconds),
        exerciseOrder: exercises.length + 1,
        weight: weight.trim() ? Number(weight) : undefined,
        executionNotes: notes.trim() || undefined,
        intensity: intensity.trim() || undefined,
        difficulty: difficulty.trim() || undefined,
      });

      setExercises((current) => [...current, data.data].sort((a, b) => a.exerciseOrder - b.exerciseOrder));
      setName("");
      setLibraryItemId("");
      setWeight("");
      setNotes("");
      setIntensity("");
      setDifficulty("");
      showSuccess("Exercício adicionado ao treino.");
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível adicionar o exercício."));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(exercise: ExerciseRecord) {
    if (!window.confirm(`Remover "${exercise.exerciseName}" deste treino?`)) return;

    try {
      await api.delete(`/exercises/${exercise.id}`);
      setExercises((current) => current.filter((item) => item.id !== exercise.id));
      showSuccess("Exercício removido.");
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível remover o exercício."));
    }
  }

  const groupedExercises = exercises.reduce<Record<string, ExerciseRecord[]>>((groups, exercise) => {
    const group = exercise.libraryItem?.muscleGroup || "Outros";
    (groups[group] ??= []).push(exercise);
    return groups;
  }, {});

  return (
    <section className="mt-5 border-t border-slate-800 pt-4">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full items-center justify-between gap-3 text-sm font-semibold text-sky-300 hover:text-sky-200"
      >
        <span className="flex items-center gap-2"><Dumbbell size={17} /> Gerenciar exercícios</span>
        {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>

      {expanded && (
        <div className="mt-4 space-y-4">
          <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2">
            {libraryItems.length > 0 && (
              <label className="text-xs text-slate-400 sm:col-span-2">
                Catálogo de exercícios
                <select value={libraryItemId} onChange={(event) => {
                  const selected = libraryItems.find((item) => item.id === event.target.value);
                  setLibraryItemId(event.target.value);
                  if (selected) setName(selected.name);
                }} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white">
                  <option value="">Cadastrar exercício manualmente</option>
                  {libraryItems.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.muscleGroup}</option>)}
                </select>
              </label>
            )}
            <label className="text-xs text-slate-400 sm:col-span-2">
              Exercício
              <input required value={name} onChange={(event) => setName(event.target.value)} maxLength={120}
                placeholder="Ex.: Supino reto" className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400">Séries
              <input required type="number" min="1" max="30" step="1" value={sets} onChange={(event) => setSets(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400">Repetições
              <input required type="number" min="1" max="100" step="1" value={repetitions} onChange={(event) => setRepetitions(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400">Descanso (segundos)
              <input required type="number" min="0" max="900" step="1" value={restSeconds} onChange={(event) => setRestSeconds(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400">Carga (kg)
              <input type="number" min="0" max="1000" step="0.5" value={weight} onChange={(event) => setWeight(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400">Intensidade
              <input maxLength={80} value={intensity} onChange={(event) => setIntensity(event.target.value)} placeholder="Ex.: moderada, 70% de 1RM"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400">Dificuldade
              <input maxLength={80} value={difficulty} onChange={(event) => setDifficulty(event.target.value)} placeholder="Ex.: intermediária"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <label className="text-xs text-slate-400 sm:col-span-2">Orientações
              <textarea rows={2} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-sm text-white" />
            </label>
            <button type="submit" disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 sm:col-span-2 sm:justify-self-start">
              <Plus size={16} /> {saving ? "Adicionando..." : "Adicionar exercício"}
            </button>
          </form>

          {loading ? <p className="text-xs text-slate-400">Carregando exercícios...</p> : exercises.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-700 p-3 text-xs text-slate-500">Nenhum exercício cadastrado neste treino.</p>
          ) : (
            <div className="space-y-4">
              {Object.entries(groupedExercises).map(([muscleGroup, groupExercises]) => (
                <section key={muscleGroup} aria-label={`Grupo muscular: ${muscleGroup}`}>
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-sky-300">{muscleGroup}</h4>
                  <ol className="space-y-2">
                    {groupExercises.map((exercise) => (
                <li key={exercise.id} className="flex items-start justify-between gap-3 rounded-lg bg-slate-900 p-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white">{exercise.exerciseOrder}. {exercise.exerciseName}</p>
                    <p className="mt-1 text-xs text-slate-400">
                      {exercise.sets} séries × {exercise.repetitions} repetições · {exercise.restSeconds}s descanso
                      {exercise.weight !== null && exercise.weight !== undefined ? ` · ${exercise.weight} kg` : ""}
                    </p>
                    {exercise.intensity && <p className="mt-1 text-xs text-sky-300">Intensidade: {exercise.intensity}</p>}
                    {exercise.difficulty && <p className="mt-1 text-xs text-amber-300">Dificuldade: {exercise.difficulty}</p>}
                    {exercise.executionNotes && <p className="mt-1 whitespace-pre-wrap text-xs text-slate-500">{exercise.executionNotes}</p>}
                    <ExercisePerformanceTracker exerciseId={exercise.id} />
                  </div>
                  <button type="button" aria-label={`Remover ${exercise.exerciseName}`} onClick={() => void handleDelete(exercise)}
                    className="shrink-0 rounded-md p-1.5 text-red-400 hover:bg-red-500/10 hover:text-red-300">
                    <Trash2 size={15} />
                  </button>
                </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
