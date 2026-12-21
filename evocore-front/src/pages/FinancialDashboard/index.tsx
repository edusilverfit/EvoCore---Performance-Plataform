import { AlertCircle, Clock3, DollarSign, Wallet, type LucideIcon } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import RevenueChart from "../../components/RevenueChart";
import { useDashboard } from "../../hooks/useDashboard";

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

const reconciliationReasonLabels: Record<string, string> = {
  chargeback_review_required: "Contestação / chargeback",
  partial_refund_review_required: "Reembolso parcial",
  paid_after_local_cancellation: "Pagamento após cancelamento local",
};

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


          <section aria-labelledby="reconciliation-heading" className="mt-6 overflow-hidden rounded-3xl border border-amber-500/30 bg-slate-950">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-5">
              <div>
                <h2 id="reconciliation-heading" className="text-lg font-bold text-white">Revisão manual de pagamentos</h2>
                <p className="mt-1 text-sm text-slate-400">Eventos do Mercado Pago que exigem conferência administrativa.</p>
              </div>
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-300">
                {data?.paymentReconciliationItems?.length ?? 0} em análise
              </span>
            </div>
            {data?.paymentReconciliationItems?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-900/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">Aluno</th>
                      <th className="px-6 py-3 font-medium">Motivo</th>
                      <th className="px-6 py-3 font-medium">Valor</th>
                      <th className="px-6 py-3 font-medium">Pagamento</th>
                      <th className="px-6 py-3 font-medium">Atualizado em</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {data.paymentReconciliationItems.map((item) => (
                      <tr key={item.id}>
                        <td className="px-6 py-4 font-medium text-white">{item.payment.studentName}</td>
                        <td className="px-6 py-4 text-amber-300">{reconciliationReasonLabels[item.reason ?? ""] ?? "Revisão necessária"}</td>
                        <td className="px-6 py-4 text-slate-200">{formatCurrency(item.payment.amount)}</td>
                        <td className="px-6 py-4 text-slate-300">{paymentStatusLabels[item.payment.status] ?? item.payment.status}</td>
                        <td className="px-6 py-4 text-slate-400">{formatDate(item.updatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-6 py-8 text-sm text-slate-400">Nenhum pagamento exige revisão manual no momento.</p>
            )}
            <p className="border-t border-slate-800 px-6 py-3 text-xs text-slate-500">
              Esta lista é informativa. A situação financeira não é alterada automaticamente por esta tela.
            </p>
          </section>

          <section className="mt-6 overflow-hidden rounded-3xl border border-slate-800 bg-slate-950">
            <div className="border-b border-slate-800 px-6 py-5">
              <h2 className="text-lg font-bold text-white">Movimentações recentes</h2>
              <p className="mt-1 text-sm text-slate-400">Últimas cobranças registradas no sistema.</p>
            </div>
            {data && data.recentPayments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="bg-slate-900/70 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-6 py-3 font-medium">Aluno</th>
                      <th className="px-6 py-3 font-medium">Vencimento</th>
                      <th className="px-6 py-3 font-medium">Valor</th>
                      <th className="px-6 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {data.recentPayments.map((payment) => (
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
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="px-6 py-8 text-sm text-slate-400">Nenhuma cobrança registrada.</p>
            )}
          </section>
        </>
      )}
    </ManagementLayout>
  );
}
