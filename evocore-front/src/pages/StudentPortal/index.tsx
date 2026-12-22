import { useEffect, useState } from "react";
import PaymentMethodSelect, { paymentMethodLabels, type EnrollmentPaymentMethod } from "../../components/PaymentMethodSelect";
import { Activity, CalendarCheck, CreditCard, Dumbbell, TrendingUp, UserRound } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import AssessmentProgress from "../../components/AssessmentProgress";
import ExercisePerformanceTracker from "../../components/ExercisePerformanceTracker";
import WorkoutSessions from "../../components/WorkoutSessions";
import { api } from "../../services/api";
import { getErrorMessage } from "../../utils/toast";

type PortalData = {
  student: { id: string; name: string; email: string; active: boolean };
  activeEnrollment: null | {
    endDate: string;
    plan: { name: string; price: number | string; durationMonths: number };
  };
  pendingEnrollment: null | {
    endDate: string;
    paymentMethod?: EnrollmentPaymentMethod | null;
    plan: { name: string; price: number | string; durationMonths: number };
  };
  workouts: Array<{
    id: string;
    name: string;
    category: string;
    goal: string | null;
    phase: string | null;
    endDate: string | null;
    exercises: Array<{
      id: string;
      exerciseName: string;
      sets: number;
      repetitions: number;
      restSeconds: number;
      weight: number | string | null;
      performances: Array<{
        id: string;
        performedAt: string;
        weight: number | string | null;
        setsCompleted: number;
        repetitionsCompleted: number;
      }>;
    }>;
  }>;
  assessments: Array<{
    id: string;
    createdAt: string;
    weight: number | string | null;
    height: number | string | null;
    bodyFatPercentage: number | string | null;
    muscleMass: number | string | null;
    bmi: number | string | null;
    observations: string | null;
  }>;
  payments: Array<{
    id: string;
    amount: number | string;
    dueDate: string;
    paidAt: string | null;
    status: "PENDING" | "PAID" | "OVERDUE" | "CANCELLED" | "REFUNDED";
    checkoutUrl: string | null;
    enrollment: { plan: { name: string } } | null;
  }>;
  attendance: Array<{ id: string; checkInAt: string }>;
  metrics: {
    totalAttendances: number;
    totalAssessments: number;
    totalPayments: number;
    overduePayments: number;
  };
};

function currency(value: number | string) {
  return Number(value).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function date(value: string) {
  return new Date(value).toLocaleDateString("pt-BR");
}

const paymentLabels = {
  PENDING: "Pendente",
  PAID: "Pago",
  OVERDUE: "Atrasado",
  CANCELLED: "Cancelado",
  REFUNDED: "Reembolsado",
};

export default function StudentPortal() {
  const [data, setData] = useState<PortalData | null>(null);
  const [availablePlans, setAvailablePlans] = useState<Array<{ id: string; name: string; price: number | string; durationMonths: number }>>([]);
  const [selectedPlanId, setSelectedPlanId] = useState(() => new URLSearchParams(window.location.search).get("planId") || "");
  const [paymentMethod, setPaymentMethod] = useState<EnrollmentPaymentMethod | "">("");
  const [enrollmentBusy, setEnrollmentBusy] = useState(false);
  const [enrollmentError, setEnrollmentError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get<{ data: Array<{ id: string; name: string; price: number | string; durationMonths: number }> }>("/api/plans/public")
      .then((response) => { if (active) setAvailablePlans(response.data.data); })
      .catch(() => { if (active) setAvailablePlans([]); });
    api.get<{ data: PortalData }>("/students/me/portal")
      .then((response) => {
        if (active) setData(response.data.data);
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, "Não foi possível carregar seu portal."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function requestEnrollment() {
    if (!availablePlans.some((plan) => plan.id === selectedPlanId) || !paymentMethod) return;
    setEnrollmentBusy(true);
    setEnrollmentError("");
    try {
      await api.post("/api/enrollments/me", { planId: selectedPlanId, paymentMethod });
      const response = await api.get<{ data: PortalData }>("/students/me/portal");
      setData(response.data.data);
      setSelectedPlanId("");
      setPaymentMethod("");
    } catch (err) {
      setEnrollmentError(getErrorMessage(err, "Não foi possível iniciar sua matrícula."));
    } finally {
      setEnrollmentBusy(false);
    }
  }

  if (loading) {
    return <ManagementLayout title="Meu EvoCore" description="Seu espaço de acompanhamento."><p className="text-slate-400">Carregando suas informações...</p></ManagementLayout>;
  }

  if (error || !data) {
    return <ManagementLayout title="Meu EvoCore" description="Seu espaço de acompanhamento."><p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-300">{error || "Não foi possível carregar os dados."}</p></ManagementLayout>;
  }

  return (
    <ManagementLayout title="Meu EvoCore" description="Acompanhe seus treinos, evolução física, frequência e pagamentos.">
      <section className="mb-7 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-5">
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-sky-500/10 p-3 text-sky-400"><UserRound size={28} /></div>
          <div>
            <h2 className="text-xl font-semibold text-white">{data.student.name}</h2>
            <p className="text-sm text-slate-400">{data.student.email}</p>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${data.student.active ? "bg-emerald-500/10 text-emerald-300" : "bg-rose-500/10 text-rose-300"}`}>
          {data.student.active ? "Conta ativa" : "Conta inativa"}
        </span>
      </section>

      <section className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Check-ins realizados", value: data.metrics.totalAttendances, icon: CalendarCheck },
          { label: "Avaliações físicas", value: data.metrics.totalAssessments, icon: Activity },
          { label: "Pagamentos registrados", value: data.metrics.totalPayments, icon: CreditCard },
          { label: "Pagamentos em atraso", value: data.metrics.overduePayments, icon: TrendingUp },
        ].map(({ label, value, icon: Icon }) => (
          <article key={label} className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
            <Icon className="mb-4 text-sky-400" size={22} />
            <p className="text-2xl font-bold text-white">{value}</p>
            <p className="mt-1 text-xs text-slate-400">{label}</p>
          </article>
        ))}
      </section>

      {!data.activeEnrollment && (
        <section className="mb-7 rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="mb-4 flex items-center gap-2">
            <CreditCard className="text-sky-400" />
            <h2 className="text-lg font-semibold">Contratar um plano</h2>
          </div>
          {data.pendingEnrollment ? (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <p className="font-semibold text-amber-200">Contratação aguardando pagamento</p>
              <p className="mt-1 text-sm text-slate-300">
                {data.pendingEnrollment.plan.name} · {currency(data.pendingEnrollment.plan.price)} · {data.pendingEnrollment.plan.durationMonths} meses.
                Sua matrícula será ativada após a confirmação do primeiro pagamento pela academia.
              </p>
              {data.pendingEnrollment.paymentMethod && <p className="mt-2 text-sm text-slate-300">Forma escolhida: {paymentMethodLabels[data.pendingEnrollment.paymentMethod]}</p>}
            </div>
          ) : availablePlans.length ? (
            <>
              <p className="mb-4 text-sm text-slate-400">Escolha uma das opções disponíveis. A matrícula só será ativada após a aprovação do primeiro pagamento.</p>
              {enrollmentError && <p role="alert" className="mb-3 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-300">{enrollmentError}</p>}
              <div className="grid gap-3 md:grid-cols-2">
                {availablePlans.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    aria-pressed={selectedPlanId === plan.id}
                    className={"rounded-xl border p-4 text-left transition " + (selectedPlanId === plan.id ? "border-sky-400 bg-sky-500/10" : "border-slate-800 bg-slate-900 hover:border-slate-600")}
                  >
                    <span className="block font-semibold text-white">{plan.name}</span>
                    <span className="mt-1 block text-lg font-bold text-sky-300">{currency(plan.price)}</span>
                    <span className="text-xs text-slate-400">{plan.durationMonths} {plan.durationMonths === 1 ? "mês" : "meses"}</span>
                  </button>
                ))}
              </div>
              <PaymentMethodSelect value={paymentMethod} onChange={setPaymentMethod} />
              <button
                type="button"
                onClick={requestEnrollment}
                disabled={!availablePlans.some((plan) => plan.id === selectedPlanId) || !paymentMethod || enrollmentBusy}
                className="mt-4 rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {enrollmentBusy ? "Criando contratação..." : "Continuar para pagamento"}
              </button>
            </>
          ) : (
            <p className="text-sm text-slate-500">Não há planos disponíveis para contratação no momento.</p>
          )}
        </section>
      )}

      <AssessmentProgress assessments={data.assessments} />

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="mb-4 flex items-center gap-2"><CreditCard className="text-sky-400" /><h2 className="text-lg font-semibold">Minha matrícula</h2></div>
          {data.activeEnrollment ? (
            <div className="rounded-xl bg-slate-900 p-4">
              <p className="font-semibold text-white">{data.activeEnrollment.plan.name}</p>
              <p className="mt-1 text-sm text-slate-400">{currency(data.activeEnrollment.plan.price)} · {data.activeEnrollment.plan.durationMonths} meses</p>
              <p className="mt-3 text-xs text-slate-500">Válida até {date(data.activeEnrollment.endDate)}</p>
            </div>
          ) : <p className="text-sm text-slate-500">Nenhuma matrícula ativa encontrada.</p>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="mb-4 flex items-center gap-2"><CalendarCheck className="text-sky-400" /><h2 className="text-lg font-semibold">Frequência recente</h2></div>
          {data.attendance.length ? <ul className="space-y-2">{data.attendance.slice(0, 6).map((item) => <li key={item.id} className="flex justify-between rounded-lg bg-slate-900 px-3 py-2 text-sm"><span className="text-slate-300">Check-in</span><time className="text-slate-400">{new Date(item.checkInAt).toLocaleString("pt-BR")}</time></li>)}</ul> : <p className="text-sm text-slate-500">Ainda não há check-ins registrados.</p>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 xl:col-span-2">
          <div className="mb-4 flex items-center gap-2"><Dumbbell className="text-sky-400" /><h2 className="text-lg font-semibold">Meus treinos</h2></div>
          {data.workouts.length ? <div className="grid gap-4 md:grid-cols-2">{data.workouts.map((workout) => (
            <article key={workout.id} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold text-white">{workout.name}</h3><span className="text-xs text-sky-300">{workout.category}</span></div>
              {workout.goal && <p className="mt-2 text-sm text-slate-400">Objetivo: {workout.goal}</p>}
              {workout.phase && <p className="mt-1 text-xs text-emerald-300">Fase: {workout.phase}</p>}
              <ul className="mt-4 space-y-2">{workout.exercises.map((exercise) => (
                <li key={exercise.id} className="rounded-lg bg-slate-950 p-3">
                  <p className="text-sm font-medium text-white">{exercise.exerciseName}</p>
                  <p className="mt-1 text-xs text-slate-400">{exercise.sets} × {exercise.repetitions} · {exercise.restSeconds}s descanso{exercise.weight ? ` · ${exercise.weight} kg` : ""}</p>
                  {exercise.performances[0] && <p className="mt-1 text-xs text-emerald-300">Último registro: {exercise.performances[0].weight ?? "—"} kg em {date(exercise.performances[0].performedAt)}</p>}
                  <ExercisePerformanceTracker exerciseId={exercise.id} />
                </li>
              ))}</ul>
              <WorkoutSessions workoutId={workout.id} />
            </article>
          ))}</div> : <p className="text-sm text-slate-500">Nenhum treino prescrito até o momento.</p>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="mb-4 flex items-center gap-2"><Activity className="text-sky-400" /><h2 className="text-lg font-semibold">Avaliações físicas</h2></div>
          {data.assessments.length ? <ul className="space-y-3">{data.assessments.map((assessment) => <li key={assessment.id} className="rounded-lg bg-slate-900 p-3">
            <p className="text-xs text-slate-500">{date(assessment.createdAt)}</p>
            <div className="mt-2 flex flex-wrap gap-3 text-sm text-slate-300">
              {assessment.weight != null && <span>Peso: {assessment.weight} kg</span>}
              {assessment.bodyFatPercentage != null && <span>Gordura: {assessment.bodyFatPercentage}%</span>}
              {assessment.muscleMass != null && <span>Massa muscular: {assessment.muscleMass} kg</span>}
              {assessment.bmi != null && <span>IMC: {assessment.bmi}</span>}
            </div>
            {assessment.observations && <p className="mt-2 text-xs text-slate-400">{assessment.observations}</p>}
          </li>)}</ul> : <p className="text-sm text-slate-500">Nenhuma avaliação registrada.</p>}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="mb-4 flex items-center gap-2"><CreditCard className="text-sky-400" /><h2 className="text-lg font-semibold">Histórico financeiro</h2></div>
          {data.payments.length ? <ul className="space-y-2">{data.payments.map((payment) => <li key={payment.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-900 p-3">
            <div>
              <p className="text-sm font-medium text-white">{currency(payment.amount)}</p>
              <p className="text-xs text-slate-500">{payment.enrollment?.plan.name || "Mensalidade"} · Vencimento {date(payment.dueDate)}</p>
              <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${payment.status === "PAID" ? "bg-emerald-500/10 text-emerald-300" : payment.status === "OVERDUE" ? "bg-rose-500/10 text-rose-300" : payment.status === "CANCELLED" || payment.status === "REFUNDED" ? "bg-slate-700 text-slate-300" : "bg-amber-500/10 text-amber-300"}`}>{paymentLabels[payment.status]}</span>
            </div>
            {(payment.status === "PENDING" || payment.status === "OVERDUE") && (
              <span className="text-xs text-slate-400">Pagamento pela academia</span>
            )}
          </li>)}</ul> : <p className="text-sm text-slate-500">Nenhum pagamento registrado.</p>}
        </section>
      </div>
    </ManagementLayout>
  );
}
