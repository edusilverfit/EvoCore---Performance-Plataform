import { Link } from "react-router-dom";
import Sidebar from "../../components/sidebar";
import AnalyticsCard from "../../components/AnalyticsCard";
import RevenueChart from "../../components/RevenueChart";
import AttendanceChart from "../../components/AttendanceChart";

import {
  Users,
  DollarSign,
  Activity,
  AlertCircle,
  Percent,
  UserPlus,
  UserMinus,
  TrendingUp,
} from "lucide-react";

import { useDashboard } from "../../hooks/useDashboard";

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("pt-BR");
}

function formatCurrency(value: number | string) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value));
}

export default function Dashboard() {

  let user: { name?: string } = {};

  try {
    user = JSON.parse(
      localStorage.getItem("user") || "{}"
    );
  } catch {
    user = {};
  }

  const {
    data,
    loading,
    error,
  } = useDashboard();

  const revenueData = [
    { month: "Jan", revenue: 12000 },
    { month: "Fev", revenue: 15000 },
    { month: "Mar", revenue: 18000 },
    { month: "Abr", revenue: 22000 },
    { month: "Mai", revenue: 26000 },
    { month: "Jun", revenue: 32000 },
  ];

  const attendanceData = [
    { day: "Seg", attendances: 52 },
    { day: "Ter", attendances: 74 },
    { day: "Qua", attendances: 81 },
    { day: "Qui", attendances: 77 },
    { day: "Sex", attendances: 95 },
    { day: "Sáb", attendances: 61 },
  ];

  return (
    <div className="flex">

      <Sidebar />

      <main
        className="
          flex-1
          min-h-screen
          bg-gradient-to-br
          from-slate-950
          via-slate-900
          to-slate-950
          p-8
        "
      >

        <h1 className="text-4xl font-bold text-white">
          Bem-vindo, {user.name || "Usuário"}
        </h1>

        <p className="text-slate-400 mt-2">
          Painel Administrativo EvoCore
        </p>

        {loading ? (

          <div className="mt-10 text-slate-400">
            Carregando métricas...
          </div>

        ) : error ? (

          <div
            role="alert"
            className="
              mt-10
              rounded-xl
              border
              border-red-500/50
              bg-red-500/10
              p-4
              text-red-300
            "
          >
            {error}
          </div>

        ) : (

          <>
            <div
              className="
                grid
                grid-cols-1
                md:grid-cols-2
                xl:grid-cols-4
                gap-6
                mt-10
              "
            >

              <AnalyticsCard
                title="Alunos Ativos"
                value={String(data?.activeStudents ?? 0)}
                icon={<Users size={22} />}
                color="sky"
              />

              <AnalyticsCard
                title="Receita Mensal"
                value={new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(data?.monthlyRevenue ?? 0)}
                icon={<DollarSign size={22} />}
                color="green"
              />

              <AnalyticsCard
                title="Receita Recebida"
                value={new Intl.NumberFormat("pt-BR", {
                  style: "currency",
                  currency: "BRL",
                }).format(data?.receivedRevenue ?? 0)}
                icon={<Activity size={22} />}
                color="violet"
              />

              <AnalyticsCard
                title="Inadimplentes"
                value={String(data?.delinquentStudents ?? 0)}
                icon={<AlertCircle size={22} />}
                color="red"
              />

            </div>

            <section className="mt-8">
              <h2 className="mb-5 text-2xl font-bold text-white">
                KPIs Avançados
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
                <AnalyticsCard
                  title="Taxa de Retenção"
                  value={
                    data?.retentionRate == null
                      ? "—"
                      : `${data.retentionRate.toLocaleString("pt-BR", {
                          minimumFractionDigits: 1,
                          maximumFractionDigits: 1,
                        })}%`
                  }
                  icon={<Percent size={22} />}
                  color="green"
                />
                <AnalyticsCard
                  title="Novas Matrículas"
                  value={String(data?.newEnrollmentsThisMonth ?? 0)}
                  icon={<UserPlus size={22} />}
                  color="sky"
                />
                <AnalyticsCard
                  title="Cancelamentos"
                  value={String(data?.cancellationsThisMonth ?? 0)}
                  icon={<UserMinus size={22} />}
                  color="red"
                />
                <AnalyticsCard
                  title="Crescimento Mensal"
                  value={
                    data?.monthlyStudentGrowth == null
                      ? "—"
                      : `${data.monthlyStudentGrowth > 0 ? "+" : ""}${data.monthlyStudentGrowth.toLocaleString("pt-BR", {
                          maximumFractionDigits: 1,
                        })}%`
                  }
                  icon={<TrendingUp size={22} />}
                  color="violet"
                />
              </div>
            </section>
          </>
        )}

        {/* Gráficos */}

        <div
          className="
            grid
            grid-cols-1
            xl:grid-cols-2
            gap-6
            mt-10
          "
        >

          <RevenueChart
            data={revenueData}
          />

          <AttendanceChart
            data={attendanceData}
          />

        </div>

        {!loading && !error && data && (
          <section className="mt-10 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <article className="rounded-3xl border border-slate-800 bg-slate-950 p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-white">Últimos alunos</h2>
                <Link to="/students" className="text-sm text-sky-300 hover:text-sky-200">
                  Ver todos
                </Link>
              </div>
              <ul className="space-y-4">
                {data.recentStudents.length === 0 ? (
                  <li className="text-sm text-slate-400">Nenhum aluno cadastrado.</li>
                ) : data.recentStudents.map((student) => (
                  <li key={student.id} className="flex items-center justify-between gap-3">
                    <Link to={`/students/${student.id}`} className="min-w-0 hover:text-sky-300">
                      <p className="truncate font-medium text-white">{student.user.name}</p>
                      <p className="truncate text-sm text-slate-400">{student.user.email}</p>
                    </Link>
                    <time className="shrink-0 text-xs text-slate-500">{formatDate(student.createdAt)}</time>
                  </li>
                ))}
              </ul>
            </article>

            <article className="rounded-3xl border border-slate-800 bg-slate-950 p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-white">Últimas avaliações</h2>
                <Link to="/assessments" className="text-sm text-sky-300 hover:text-sky-200">
                  Ver avaliações
                </Link>
              </div>
              <ul className="space-y-4">
                {data.recentAssessments.length === 0 ? (
                  <li className="text-sm text-slate-400">Nenhuma avaliação registrada.</li>
                ) : data.recentAssessments.map((assessment) => (
                  <li key={assessment.id} className="flex items-center justify-between gap-3">
                    <Link to={`/students/${assessment.student.id}`} className="min-w-0 hover:text-sky-300">
                      <p className="truncate font-medium text-white">{assessment.student.user.name}</p>
                      <p className="text-sm text-slate-400">
                        Peso: {assessment.weight == null ? "—" : `${Number(assessment.weight).toLocaleString("pt-BR")} kg`}
                      </p>
                    </Link>
                    <time className="shrink-0 text-xs text-slate-500">{formatDate(assessment.createdAt)}</time>
                  </li>
                ))}
              </ul>
            </article>

            <article className="rounded-3xl border border-slate-800 bg-slate-950 p-6">
              <div className="mb-5 flex items-center justify-between gap-3">
                <h2 className="text-xl font-bold text-white">Pagamentos recentes</h2>
              </div>
              <ul className="space-y-4">
                {data.recentPayments.length === 0 ? (
                  <li className="text-sm text-slate-400">Nenhum pagamento registrado.</li>
                ) : data.recentPayments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3">
                    <Link to={`/students/${payment.student.id}`} className="min-w-0 hover:text-sky-300">
                      <p className="truncate font-medium text-white">{payment.student.user.name}</p>
                      <p className="text-sm text-slate-400">{formatCurrency(payment.amount)}</p>
                    </Link>
                    <div className="shrink-0 text-right">
                      <span className={`text-xs font-semibold ${payment.status === "PAID" ? "text-green-400" : payment.status === "OVERDUE" ? "text-red-400" : "text-amber-300"}`}>
                        {payment.status === "PAID" ? "Pago" : payment.status === "OVERDUE" ? "Atrasado" : payment.status === "CANCELLED" ? "Cancelado" : "Pendente"}
                      </span>
                      <p className="text-xs text-slate-500">{formatDate(payment.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </article>
          </section>
        )}

      </main>

    </div>
  );
}