import { useEffect, useState, type FormEvent } from "react";
import ManagementLayout from "../../components/ManagementLayout";
import { useInstructors } from "../../hooks/useInstructors";
import WorkoutExercises from "../../components/WorkoutExercises";
import WorkoutSessions from "../../components/WorkoutSessions";
import { useStudents } from "../../hooks/useStudents";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";
import {
  isWorkoutCategory,
  workoutCategories,
  workoutCategoryLabels,
  type WorkoutCategory,
} from "../../constants/workout-categories";

type WorkoutRecord = {
  id: string;
  name: string;
  category: WorkoutCategory;
  notes?: string | null;
  goal?: string | null;
  phase?: "BASE" | "HYPERTROPHY" | "STRENGTH" | "DELOAD" | "CONDITIONING" | null;
  startDate?: string | null;
  endDate?: string | null;
  durationWeeks?: number | null;
  frequencyPerWeek?: number | null;
  trainingDays?: string[] | null;
  split?: string | null;
  createdAt?: string;
  studentId: string;
  instructorId: string;
  student?: {
    user?: {
      name: string;
    };
  };
  instructor?: {
    user?: {
      name: string;
    };
  };
};

const trainingWeekdays = [
  { value: "MONDAY", label: "Segunda" },
  { value: "TUESDAY", label: "Terça" },
  { value: "WEDNESDAY", label: "Quarta" },
  { value: "THURSDAY", label: "Quinta" },
  { value: "FRIDAY", label: "Sexta" },
  { value: "SATURDAY", label: "Sábado" },
  { value: "SUNDAY", label: "Domingo" },
] as const;

export default function Workouts() {
  const { students, loading: studentsLoading, error: studentsError } =
    useStudents();
  const { instructors, loading: instructorsLoading, error: instructorsError } =
    useInstructors();
  const [workouts, setWorkouts] = useState<WorkoutRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<WorkoutCategory>("STRENGTH");
  const [notes, setNotes] = useState("");
  const [goal, setGoal] = useState("");
  const [phase, setPhase] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [durationWeeks, setDurationWeeks] = useState("");
  const [frequencyPerWeek, setFrequencyPerWeek] = useState("");
  const [trainingDays, setTrainingDays] = useState<string[]>([]);
  const [split, setSplit] = useState("");
  const [modalityFormat, setModalityFormat] = useState("AMRAP");
  const [durationMinutes, setDurationMinutes] = useState("20");
  const [rounds, setRounds] = useState("3");
  const [workSeconds, setWorkSeconds] = useState("40");
  const [restSeconds, setRestSeconds] = useState("20");
  const [stationLines, setStationLines] = useState("");
  const [studentId, setStudentId] = useState("");
  const [instructorId, setInstructorId] = useState("");

  useEffect(() => {
    let active = true;

    async function loadWorkouts() {
      try {
        const response = await api.get("/workouts");
        const records = response.data?.data;

        if (!Array.isArray(records)) {
          throw new Error("Resposta inválida ao carregar treinos.");
        }

        if (active) {
          setWorkouts(records);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar os treinos."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadWorkouts();

    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);

    try {
      const stationRows = stationLines.split("\\n").map((line) => line.trim()).filter(Boolean);
      const modalityConfig = category === "CROSSFIT"
        ? { format: modalityFormat, durationMinutes: Number(durationMinutes), ...(rounds ? { rounds: Number(rounds) } : {}) }
        : category === "FUNCTIONAL"
          ? { format: "CIRCUIT", rounds: Number(rounds), workSeconds: Number(workSeconds), restSeconds: Number(restSeconds), stations: stationRows.map((name) => ({ name })) }
          : category === "HYROX"
            ? { format: "HYROX", stations: stationRows.map((line) => {
                const [name, distance, load, time] = line.split("|").map((value) => value.trim());
                return { name, ...(distance ? { distanceMeters: Number(distance) } : {}), ...(load ? { loadKg: Number(load) } : {}), ...(time ? { targetSeconds: Number(time) } : {}) };
              }) }
            : undefined;
      const response = await api.post<{ data: WorkoutRecord }>("/workouts", {
        name: name.trim(),
        category,
        notes: notes.trim() || undefined,
        studentId,
        instructorId,
        goal: goal.trim() || undefined,
        phase: phase || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        durationWeeks: durationWeeks ? Number(durationWeeks) : undefined,
        frequencyPerWeek: frequencyPerWeek ? Number(frequencyPerWeek) : undefined,
        trainingDays,
        split: split || undefined,
        modalityConfig,
      });

      const created = response.data.data;
      setWorkouts((current) => [
        {
          ...created,
          student: students.find((student) => student.id === studentId),
          instructor: instructors.find(
            (instructor) => instructor.id === instructorId
          ),
        },
        ...current,
      ]);
      setName("");
      setCategory("STRENGTH");
      setNotes("");
      setGoal("");
      setPhase("");
      setStartDate("");
      setEndDate("");
      setDurationWeeks("");
      setFrequencyPerWeek("");
      setTrainingDays([]);
      setSplit("");
      setModalityFormat("AMRAP");
      setDurationMinutes("20");
      setRounds("3");
      setWorkSeconds("40");
      setRestSeconds("20");
      setStationLines("");
      showSuccess("Treino criado com sucesso.");
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível criar o treino.");
      setError(message);
      showError(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(workout: WorkoutRecord) {
    if (!window.confirm(`Excluir o treino "${workout.name}"?`)) {
      return;
    }

    setError("");

    try {
      await api.delete(`/workouts/${workout.id}`);
      setWorkouts((current) =>
        current.filter((item) => item.id !== workout.id)
      );
      showSuccess("Treino excluído com sucesso.");
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível excluir o treino.");
      setError(message);
      showError(message);
    }
  }

  const activeStudents = students.filter((student) => student.active);
  const pageError = error || studentsError || instructorsError;

  return (
    <ManagementLayout
      title="Treinos"
      description="Crie e acompanhe os planos de treino dos alunos."
    >
      {pageError && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-300"
        >
          {pageError}
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="mb-8 grid gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-5 md:grid-cols-2"
      >
        <h2 className="text-xl font-semibold md:col-span-2">
          Criar treino
        </h2>
        <label className="text-sm text-slate-300">
          Nome do treino
          <input
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <label className="text-sm text-slate-300">
          Modalidade
          <select
            required
            value={category}
            onChange={(event) => {
              if (isWorkoutCategory(event.target.value)) {
                setCategory(event.target.value);
              }
            }}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          >
            {workoutCategories.map((workoutCategory) => (
              <option key={workoutCategory.value} value={workoutCategory.value}>
                {workoutCategory.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-300">
          Aluno
          <select
            required
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            disabled={studentsLoading}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          >
            <option value="">Selecione um aluno</option>
            {activeStudents.map((student) => (
              <option key={student.id} value={student.id}>
                {student.user?.name || student.user?.email || student.id}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-300">
          Instrutor
          <select
            required
            value={instructorId}
            onChange={(event) => setInstructorId(event.target.value)}
            disabled={instructorsLoading}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          >
            <option value="">Selecione um instrutor</option>
            {instructors.map((instructor) => (
              <option key={instructor.id} value={instructor.id}>
                {instructor.user?.name || instructor.id}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-300">
          Objetivo do ciclo
          <input maxLength={500} value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="Ex.: Hipertrofia e força"
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
        </label>
        <label className="text-sm text-slate-300">
          Fase de periodização
          <select value={phase} onChange={(event) => setPhase(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white">
            <option value="">Não definida</option>
            <option value="BASE">Base</option>
            <option value="HYPERTROPHY">Hipertrofia</option>
            <option value="STRENGTH">Força</option>
            <option value="DELOAD">Deload / recuperação</option>
            <option value="CONDITIONING">Condicionamento</option>
          </select>
        </label>
        <label className="text-sm text-slate-300">
          Início do ciclo
          <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
        </label>
        <label className="text-sm text-slate-300">
          Fim do ciclo
          <input type="date" min={startDate || undefined} value={endDate} onChange={(event) => setEndDate(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
        </label>
        <label className="text-sm text-slate-300">
          Duração (semanas)
          <input type="number" min="1" max="52" value={durationWeeks} onChange={(event) => setDurationWeeks(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
        </label>
        <label className="text-sm text-slate-300">
          Frequência semanal
          <input type="number" min="1" max="14" value={frequencyPerWeek} onChange={(event) => setFrequencyPerWeek(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
        </label>
        <label className="text-sm text-slate-300">
          Divisão do treino
          <select value={split} onChange={(event) => setSplit(event.target.value)} className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white">
            <option value="">Não definida</option>
            {["A", "B", "C", "D", "E"].map((value) => <option key={value} value={value}>Treino {value}</option>)}
          </select>
        </label>
        {(category === "CROSSFIT" || category === "FUNCTIONAL" || category === "HYROX") && (
          <fieldset className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-4 md:col-span-2">
            <legend className="px-2 text-sm font-semibold text-violet-200">Prescrição específica da modalidade</legend>
            {category === "CROSSFIT" && <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm text-slate-300">Formato WOD
                <select value={modalityFormat} onChange={(event) => setModalityFormat(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white">
                  <option value="AMRAP">AMRAP</option><option value="EMOM">EMOM</option><option value="FOR_TIME">For Time</option>
                </select>
              </label>
              <label className="text-sm text-slate-300">Duração / time cap (min)
                <input type="number" min="1" max="240" required value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white" />
              </label>
              <label className="text-sm text-slate-300">Rounds (opcional)
                <input type="number" min="1" max="100" value={rounds} onChange={(event) => setRounds(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white" />
              </label>
            </div>}
            {category === "FUNCTIONAL" && <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-sm text-slate-300">Rounds
                <input type="number" min="1" max="20" required value={rounds} onChange={(event) => setRounds(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white" />
              </label>
              <label className="text-sm text-slate-300">Execução por estação (s)
                <input type="number" min="1" max="3600" required value={workSeconds} onChange={(event) => setWorkSeconds(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white" />
              </label>
              <label className="text-sm text-slate-300">Intervalo (s)
                <input type="number" min="0" max="3600" required value={restSeconds} onChange={(event) => setRestSeconds(event.target.value)} className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-2 text-white" />
              </label>
            </div>}
            {(category === "FUNCTIONAL" || category === "HYROX") && <label className="mt-3 block text-sm text-slate-300">
              {category === "FUNCTIONAL" ? "Estações (uma por linha)" : "Estações Hyrox (nome | distância em metros | carga em kg | tempo-alvo em segundos)"}
              <textarea required rows={4} value={stationLines} onChange={(event) => setStationLines(event.target.value)} placeholder={category === "FUNCTIONAL" ? "Agachamento\nFlexão\nPrancha" : "SkiErg | 1000\nSled Push | 50 | 152\nFarmer Carry | 200 | 24"}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
            </label>}
          </fieldset>
        )}
        <fieldset className="rounded-xl border border-slate-800 p-4 md:col-span-2">
          <legend className="px-2 text-sm font-medium text-slate-300">Calendário semanal</legend>
          <p className="mb-3 text-xs text-slate-500">Selecione os dias em que este treino será realizado.</p>
          <div className="flex flex-wrap gap-2">
            {trainingWeekdays.map((day) => {
              const selected = trainingDays.includes(day.value);
              return (
                <label key={day.value} className={`cursor-pointer rounded-lg border px-3 py-2 text-sm transition ${selected ? "border-sky-400 bg-sky-500/15 text-sky-200" : "border-slate-700 text-slate-400 hover:border-slate-500"}`}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selected}
                    onChange={() => setTrainingDays((current) => selected
                      ? current.filter((item) => item !== day.value)
                      : [...current, day.value])}
                  />
                  {day.label}
                </label>
              );
            })}
          </div>
        </fieldset>
        <label className="text-sm text-slate-300 md:col-span-2">
          Observações
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <button
          type="submit"
          disabled={
            saving ||
            studentsLoading ||
            instructorsLoading ||
            activeStudents.length === 0 ||
            instructors.length === 0
          }
          className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50 md:col-span-2 md:justify-self-start"
        >
          {saving ? "Salvando..." : "Criar treino"}
        </button>
      </form>

      <section aria-labelledby="workouts-heading">
        <h2 id="workouts-heading" className="mb-4 text-xl font-semibold">
          Treinos cadastrados
        </h2>
        {loading ? (
          <p className="text-slate-400">Carregando treinos...</p>
        ) : workouts.length === 0 ? (
          <p className="rounded-xl border border-slate-800 p-5 text-slate-400">
            Nenhum treino cadastrado.
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {workouts.map((workout) => (
              <article
                key={workout.id}
                className="rounded-2xl border border-slate-800 bg-slate-950 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h3 className="text-lg font-semibold">{workout.name}</h3>
                  <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
                    {workoutCategoryLabels[workout.category]}
                  </span>
                </div>
                <p className="mt-3 text-sm text-slate-400">
                  Aluno: {workout.student?.user?.name || workout.studentId}
                </p>
                <p className="text-sm text-slate-400">
                  Instrutor:{" "}
                  {workout.instructor?.user?.name || workout.instructorId}
                </p>
                {workout.split && <p className="mt-2 text-sm font-semibold text-sky-300">Divisão: {workout.split}</p>}
                {workout.goal && <p className="mt-3 text-sm text-slate-300"><span className="text-slate-500">Objetivo:</span> {workout.goal}</p>}
                {(workout.phase || workout.durationWeeks || workout.frequencyPerWeek || workout.startDate || workout.endDate) && (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-400">
                    {workout.phase && <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-emerald-300">{workout.phase}</span>}
                    {workout.durationWeeks && <span className="rounded-full bg-slate-800 px-2.5 py-1">{workout.durationWeeks} semanas</span>}
                    {workout.frequencyPerWeek && <span className="rounded-full bg-slate-800 px-2.5 py-1">{workout.frequencyPerWeek}x por semana</span>}
                    {workout.startDate && <span>Início: {new Date(workout.startDate).toLocaleDateString("pt-BR")}</span>}
                    {workout.endDate && <span>Fim: {new Date(workout.endDate).toLocaleDateString("pt-BR")}</span>}
                  </div>
                )}
                {workout.trainingDays && workout.trainingDays.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Agenda semanal</p>
                    <div className="flex flex-wrap gap-1.5">
                      {trainingWeekdays.filter((day) => workout.trainingDays?.includes(day.value)).map((day) => (
                        <span key={day.value} className="rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs text-emerald-300">{day.label}</span>
                      ))}
                    </div>
                  </div>
                )}
                {workout.notes && (
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">
                    {workout.notes}
                  </p>
                )}
                <WorkoutExercises workoutId={workout.id} />
                <WorkoutSessions workoutId={workout.id} allowScheduling />
                {workout.createdAt && (
                  <p className="mt-3 text-xs text-slate-500">
                    Criado em{" "}
                    {new Date(workout.createdAt).toLocaleDateString("pt-BR")}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(workout)}
                  className="mt-4 text-sm text-red-400 hover:text-red-300"
                >
                  Excluir treino
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </ManagementLayout>
  );
}
