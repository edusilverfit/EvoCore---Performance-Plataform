import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, X } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import { useInstructors } from "../../hooks/useInstructors";
import { useStudents } from "../../hooks/useStudents";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";

type Appointment = {
  id: string;
  scheduledAt: string;
  durationMinutes: number;
  notes: string | null;
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  student: { id: string; user: { name: string } };
  instructor: { id: string; user: { name: string } };
};

const weekDays = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function localDateTimeValue(date: Date) {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localDate.toISOString().slice(0, 16);
}

function initialScheduleDate() {
  const date = new Date();
  date.setMinutes(0, 0, 0);
  date.setHours(date.getHours() + 1);
  return localDateTimeValue(date);
}

function statusLabel(status: Appointment["status"]) {
  if (status === "COMPLETED") return "Concluída";
  if (status === "CANCELLED") return "Cancelada";
  return "Agendada";
}

export default function AssessmentAgenda() {
  const { students, loading: studentsLoading, error: studentsError } = useStudents();
  const { instructors, loading: instructorsLoading, error: instructorsError } = useInstructors();
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [studentId, setStudentId] = useState("");
  const [instructorId, setInstructorId] = useState("");
  const [scheduledAt, setScheduledAt] = useState(initialScheduleDate);
  const [minimumScheduleDate] = useState(() => localDateTimeValue(new Date()));
  const [todayKey] = useState(() => localDateKey(new Date()));
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [notes, setNotes] = useState("");

  const activeStudents = useMemo(
    () => students.filter((student) => student.active),
    [students]
  );

  const selectedStudentId = studentId || activeStudents[0]?.id || "";
  const selectedInstructorId = instructorId || instructors[0]?.id || "";

  const fetchAppointments = useCallback(async () => {
    const from = new Date(month.getFullYear(), month.getMonth(), 1);
    const to = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const response = await api.get("/assessment-appointments", {
      params: { from: from.toISOString(), to: to.toISOString() },
    });
    if (!Array.isArray(response.data?.data)) {
      throw new Error("Resposta inválida ao carregar a agenda.");
    }
    return response.data.data as Appointment[];
  }, [month]);

  useEffect(() => {
    let active = true;
    fetchAppointments()
      .then((records) => {
        if (active) setAppointments(records);
      })
      .catch((err: unknown) => {
        if (active) {
          const message = getErrorMessage(err, "Não foi possível carregar a agenda.");
          setError(message);
          showError(message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [fetchAppointments, refreshKey]);

  function retryAppointments() {
    setLoading(true);
    setError("");
    fetchAppointments()
      .then(setAppointments)
      .catch((err: unknown) => {
        const message = getErrorMessage(err, "Não foi possível carregar a agenda.");
        setError(message);
        showError(message);
      })
      .finally(() => setLoading(false));
  }

  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const leadingDays = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const calendarCells = [
    ...Array.from({ length: leadingDays }, () => null),
    ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
  ];
  const selectedAppointments = appointments.filter(
    (appointment) => localDateKey(new Date(appointment.scheduledAt)) === localDateKey(selectedDate)
  );

  function changeMonth(offset: number) {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    setLoading(true);
    setError("");
    setMonth(nextMonth);
    setSelectedDate(nextMonth);
  }

  function goToToday() {
    const today = new Date();
    setLoading(true);
    setError("");
    setMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(today);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedStudentId || !selectedInstructorId) {
      showError("Selecione um aluno e um instrutor.");
      return;
    }

    const date = new Date(scheduledAt);
    if (Number.isNaN(date.getTime()) || date <= new Date()) {
      showError("Escolha uma data futura para a avaliação.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      await api.post("/assessment-appointments", {
        studentId: selectedStudentId,
        instructorId: selectedInstructorId,
        scheduledAt: date.toISOString(),
        durationMinutes,
        notes: notes.trim() || undefined,
      });
      setLoading(true);
      setError("");
      setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
      setSelectedDate(date);
      setNotes("");
      showSuccess("Avaliação agendada com sucesso.");
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível agendar a avaliação.");
      setError(message);
      showError(message);
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(appointment: Appointment, status: "COMPLETED" | "CANCELLED") {
    setLoading(true);
    setError("");
    try {
      await api.patch(`/assessment-appointments/${appointment.id}/status`, { status });
      setRefreshKey((current) => current + 1);
      showSuccess(status === "COMPLETED" ? "Agendamento concluído." : "Agendamento cancelado.");
    } catch (err) {
      setLoading(false);
      showError(getErrorMessage(err, "Não foi possível atualizar o agendamento."));
    }
  }

  return (
    <ManagementLayout
      title="Agenda de Avaliações"
      description="Agende avaliações físicas e acompanhe os compromissos por mês."
    >
      {(studentsError || instructorsError) && (
        <p role="alert" className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-red-200">
          {studentsError || instructorsError}
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.35fr)_minmax(360px,0.9fr)]">
        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 md:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
                <CalendarDays size={22} aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-xl font-bold text-white">
                  {month.toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                </h2>
                <p className="text-sm text-slate-400">{appointments.length} compromissos no mês</p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Mês anterior"
                onClick={() => changeMonth(-1)}
                className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
              >
                <ArrowLeft size={18} />
              </button>
              <button
                type="button"
                onClick={goToToday}
                className="rounded-lg border border-slate-700 px-3 text-sm text-slate-200 hover:bg-slate-800"
              >
                Hoje
              </button>
              <button
                type="button"
                aria-label="Próximo mês"
                onClick={() => changeMonth(1)}
                className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800"
              >
                <ArrowRight size={18} />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {weekDays.map((day) => (
              <div key={day} className="py-2 text-center text-xs font-semibold uppercase text-slate-500">
                {day}
              </div>
            ))}
            {calendarCells.map((day, index) => {
              if (!day) return <div key={`empty-${index}`} aria-hidden="true" />;
              const date = new Date(month.getFullYear(), month.getMonth(), day);
              const dayAppointments = appointments.filter(
                (appointment) => localDateKey(new Date(appointment.scheduledAt)) === localDateKey(date)
              );
              const selected = localDateKey(date) === localDateKey(selectedDate);
              const today = localDateKey(date) === todayKey;
              return (
                <button
                  type="button"
                  key={day}
                  onClick={() => setSelectedDate(date)}
                  aria-pressed={selected}
                  className={`min-h-16 rounded-xl border p-2 text-left transition sm:min-h-20 ${selected ? "border-sky-400 bg-sky-500/15" : "border-transparent hover:border-slate-700 hover:bg-slate-900"}`}
                >
                  <span className={`flex h-7 w-7 items-center justify-center rounded-full text-sm ${today ? "bg-sky-500 font-bold text-slate-950" : "text-slate-200"}`}>
                    {day}
                  </span>
                  {dayAppointments.length > 0 && (
                    <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                      <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
                      {dayAppointments.length} {dayAppointments.length === 1 ? "avaliação" : "avaliações"}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-7 border-t border-slate-800 pt-5">
            <h3 className="mb-4 font-semibold text-white">
              {selectedDate.toLocaleDateString("pt-BR", { dateStyle: "full" })}
            </h3>
            {error ? (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                <p>{error}</p>
                <button type="button" onClick={retryAppointments} className="mt-2 font-semibold underline">
                  Tentar novamente
                </button>
              </div>
            ) : loading ? (
              <p className="text-sm text-slate-400">Carregando compromissos...</p>
            ) : selectedAppointments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-700 p-5 text-sm text-slate-400">
                Nenhuma avaliação agendada para este dia.
              </p>
            ) : (
              <ul className="space-y-3">
                {selectedAppointments.map((appointment) => (
                  <li key={appointment.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-white">{appointment.student.user.name}</p>
                        <p className="mt-1 text-sm text-slate-400">
                          {new Date(appointment.scheduledAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                          {" · "}{appointment.durationMinutes} min
                        </p>
                        <p className="mt-1 text-xs text-slate-500">Instrutor: {appointment.instructor.user.name}</p>
                      </div>
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${appointment.status === "SCHEDULED" ? "bg-sky-500/15 text-sky-300" : appointment.status === "COMPLETED" ? "bg-emerald-500/15 text-emerald-300" : "bg-slate-700 text-slate-300"}`}>
                        {statusLabel(appointment.status)}
                      </span>
                    </div>
                    {appointment.notes && <p className="mt-3 whitespace-pre-wrap text-sm text-slate-300">{appointment.notes}</p>}
                    {appointment.status === "SCHEDULED" && (
                      <div className="mt-4 flex gap-2">
                        <button
                          type="button"
                          onClick={() => void updateStatus(appointment, "COMPLETED")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25"
                        >
                          <Check size={15} /> Concluir
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateStatus(appointment, "CANCELLED")}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                        >
                          <X size={15} /> Cancelar
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950 p-5 md:p-6">
          <div>
            <h2 className="text-xl font-bold text-white">Agendar avaliação</h2>
            <p className="mt-1 text-sm text-slate-400">O aluno e o instrutor receberão uma notificação.</p>
          </div>
          <label className="block text-sm text-slate-300">
            Aluno
            <select
              required
              value={selectedStudentId}
              onChange={(event) => setStudentId(event.target.value)}
              disabled={studentsLoading || activeStudents.length === 0}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            >
              <option value="">Selecione um aluno</option>
              {activeStudents.map((student) => (
                <option key={student.id} value={student.id}>{student.user?.name || student.user?.email}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-slate-300">
            Instrutor
            <select
              required
              value={selectedInstructorId}
              onChange={(event) => setInstructorId(event.target.value)}
              disabled={instructorsLoading || instructors.length === 0}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            >
              <option value="">Selecione um instrutor</option>
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>{instructor.user?.name || instructor.id}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-slate-300">
            Data e horário
            <input
              required
              type="datetime-local"
              value={scheduledAt}
              min={minimumScheduleDate}
              onChange={(event) => setScheduledAt(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            />
          </label>
          <label className="block text-sm text-slate-300">
            Duração
            <select
              value={durationMinutes}
              onChange={(event) => setDurationMinutes(Number(event.target.value))}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            >
              {[30, 45, 60, 90, 120].map((minutes) => (
                <option key={minutes} value={minutes}>{minutes} minutos</option>
              ))}
            </select>
          </label>
          <label className="block text-sm text-slate-300">
            Observações
            <textarea
              rows={3}
              maxLength={1000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            />
          </label>
          <button
            type="submit"
            disabled={saving || studentsLoading || instructorsLoading || activeStudents.length === 0 || instructors.length === 0}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Clock3 size={18} />
            {saving ? "Agendando..." : "Confirmar agendamento"}
          </button>
        </form>
      </div>
    </ManagementLayout>
  );
}
