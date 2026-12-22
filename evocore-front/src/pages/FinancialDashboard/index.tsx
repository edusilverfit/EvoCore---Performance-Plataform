import { AlertCircle, Clock3, DollarSign, Wallet, type LucideIcon } from "lucide-react";
import { useState } from "react";
import ManagementLayout from "../../components/ManagementLayout";
import RevenueChart from "../../components/RevenueChart";
import { useDashboard } from "../../hooks/useDashboard";
import { financialCsv } from "../../utils/financial-export";
import { downloadCsv } from "../../utils/download-csv";
import { api } from "../../services/api";
import { paymentMethodLabels } from "../../components/PaymentMethodSelect";
import { getErrorMessage } from "../../utils/toast";

function formatCurrency(value: number | string | null | undefined) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(value ?? 0));
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
}

const paymentStatusLabels: Record<string, string> = {
  PAID: "Pago",
  PENDING: "Pendente",
  OVERDUE: "Atrasado",
  CANCELLED: "Cancelado",
  REFUNDED: "Reembolsado",
};

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
  tone: "green" | "amber" | "red" | "sky";
}) {
  const tones = {
    green: "border-emerald-500/20 bg-emerald-500/10 text-emerald-300",
    amber: "border-amber-500/20 bg-amber-500/10 text-amber-300",
    red: "border-red-500/20 bg-red-500/10 text-red-300",
    sky: "border-sky-500/20 bg-sky-500/10 text-sky-300",
  };

  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-400">{title}</p>
          <p className="mt-3 text-2xl font-bold text-white">{value}</p>
          <p className="mt-2 text-xs text-slate-500">{description}</p>
        </div>
        <span className={`rounded-xl border p-3 ${tones[tone]}`}>
          <Icon size={21} aria-hidden="true" />
        </span>
      </div>
    </article>
  );
}

export default function FinancialDashboard() {
  const { data, loading, error } = useDashboard();
  const [status, setStatus] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [paymentBusy, setPaymentBusy] = useState<string | null>(null);

  async function confirmPayment(id: string) {
    if (!window.confirm("Confirma que a academia recebeu este pagamento?")) return;
    setPaymentBusy(id);
    setPaymentError("");
    try {
      await api.patch(`/api/payments/${id}/pay`);
      window.location.reload();
    } catch (err) {
      setPaymentError(getErrorMessage(err, "Não foi possível registrar o pagamento."));
      setPaymentBusy(null);
    }
  }
  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const payments = (data?.recentPayments ?? []).filter((payment) =>
    (!status || payment.status === status) &&
    normalize(payment.student.user.name).includes(normalize(studentSearch.trim()))
  );

  return (
    <ManagementLayout
      title="Dashboard Financeiro"
      description="Acompanhe receitas, cobranças pendentes e inadimplência da academia."
    >
      {loading ? (
        <p role="status" className="rounded-xl border border-slate-800 bg-slate-950 p-5 text-slate-400">
          Carregando indicadores financeiros...
        </p>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-5 text-red-300">
          {error}
        </p>
      ) : (
        <>
          <section aria-label="Indicadores financeiros" className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <MetricCard
              title="Receita recebida no mês"
              value={formatCurrency(data?.monthlyRevenue)}
              description="Pagamentos confirmados neste mês"
              icon={DollarSign}
              tone="green"
            />
            <MetricCard
              title="Receita recebida acumulada"
              value={formatCurrency(data?.receivedRevenue)}
              description="Total de pagamentos confirmados"
              icon={Wallet}
              tone="sky"
            />
            <MetricCard
              title="Em aberto"
              value={formatCurrency(data?.pendingRevenue)}
              description="Cobranças aguardando pagamento"
              icon={Clock3}
              tone="amber"
            />
            <MetricCard
              title="Em atraso"
              value={formatCurrency(data?.overdueRevenue)}
              description={`${data?.delinquentStudents ?? 0} alunos com cobranças vencidas`}
              icon={AlertCircle}
              tone="red"
            />
          </section>

          <section className="mt-6 grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(280px,1fr)]">
            <div>
              <RevenueChart data={data?.monthlyRevenueHistory ?? []} />
              <p className="mt-2 text-xs text-slate-500">
                Valores representam pagamentos confirmados nos últimos seis meses.
              </p>
            </div>

            <article className="rounded-3xl border border-slate-800 bg-slate-950 p-6">
              <h2 className="text-lg font-bold text-white">Resumo de cobranças</h2>
              <dl className="mt-5 space-y-4">
                <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <dt className="text-sm text-slate-400">Alunos ativos</dt>
                  <dd className="font-semibold text-white">{data?.activeStudents ?? 0}</dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-b border-slate-800 pb-4">
                  <dt className="text-sm text-slate-400">Alunos inadimplentes</dt>
                  <dd className="font-semibold text-red-300">{data?.delinquentStudents ?? 0}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-sm text-slate-400">Taxa de retenção</dt>
                  <dd className="font-semibold text-white">
                    {data?.retentionRate == null
                      ? "—"
                      : `${data.retentionRate.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`}
                  </dd>
                </div>
              </dl>
            </article>
          </section>

          <section className="mt-6 overflow-hidden rounded-3xl border border-slate-800 bg-slate-950">
            <div className="border-b border-slate-800 px-6 py-5">
              <h2 className="text-lg font-bold text-white">Movimentações recentes</h2>
              <p className="mt-1 text-sm text-slate-400">Últimas cobranças registradas no sistema.</p>
              {paymentError && <p role="alert" className="mt-3 text-sm text-rose-300">{paymentError}</p>}
              {!!data?.recentPayments.length && <div className="mt-4 flex flex-wrap gap-3">
                <label className="text-sm text-slate-400">Buscar aluno
                  <input value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Nome do aluno" className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 p-2 text-white" />
                </label>
                <label className="text-sm text-slate-400">Status
                  <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 p-2 text-white">
                    <option value="">Todos</option>
                    {Object.entries(paymentStatusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </label>
                <button type="button" disabled={!payments.length}
                  onClick={() => downloadCsv(financialCsv(payments, paymentStatusLabels), "movimentacoes-recentes.csv")}
                  className="self-end rounded-lg border border-sky-500/40 px-4 py-2 text-sm font-semibold text-sky-300 disabled:opacity-50">
                  Exportar CSV
                </button>
              </div>}
            </div>
            {payments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="bg-slate-900/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">Aluno</th>
                      <th className="px-6 py-3 font-medium">Vencimento</th>
                      <th className="px-6 py-3 font-medium">Valor</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                      <th className="px-6 py-3 font-medium">Forma</th>
                      <th className="px-6 py-3 font-medium">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {payments.map((payment) => (
                      <tr key={payment.id}>
                        <td className="px-6 py-4 font-medium text-white">{payment.student.user.name}</td>
                        <td className="px-6 py-4 text-slate-400">{formatDate(payment.dueDate)}</td>
                        <td className="px-6 py-4 text-slate-200">{formatCurrency(payment.amount)}</td>
                        <td className="px-6 py-4">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            payment.status === "PAID"
                              ? "bg-emerald-500/10 text-emerald-300"
                              : payment.status === "OVERDUE"
                                ? "bg-red-500/10 text-red-300"
                                : "bg-amber-500/10 text-amber-300"
                          }`}>
                            {paymentStatusLabels[payment.status] ?? "Indefinido"}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-slate-400">
                          {payment.enrollment?.paymentMethod ? paymentMethodLabels[payment.enrollment.paymentMethod] : "—"}
                        </td>
                        <td className="px-6 py-4">
                          {(payment.status === "PENDING" || payment.status === "OVERDUE") && (
                            <button type="button" disabled={paymentBusy !== null} onClick={() => void confirmPayment(payment.id)}
                              className="rounded-lg border border-sky-500/40 px-3 py-2 text-xs text-sky-300">
                              Registrar recebimento
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-6 py-8 text-sm text-slate-400">{data?.recentPayments.length ? "Nenhuma cobrança corresponde aos filtros." : "Nenhuma cobrança registrada."}</p>
            )}
          </section>
        </>
      )}
    </ManagementLayout>
  );
}
