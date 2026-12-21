import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Activity, CheckCircle2, Clock3, Database, HardDrive, Mail, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";

type HealthResponse = {
  status: "operational" | "degraded";
  checkedAt: string;
  database: { status: "available" | "unavailable" };
  backup: {
    schedulerEnabled: boolean;
    status: "idle" | "running" | "succeeded" | "failed";
    lastStartedAt: string | null;
    lastFinishedAt: string | null;
    lastSuccessAt: string | null;
    lastFailureAt: string | null;
    durationMs: number | null;
    attempt: number | null;
    encryptionConfigured: boolean;
    remoteStorageConfigured: boolean;
    alertEmailConfigured: boolean;
  };
  notes: string[];
};

function formatDate(value: string | null) {
  if (!value) return "Ainda não registrado nesta execução";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Data indisponível";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
  }).format(date);
}

function StatusPill({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${ok ? "bg-emerald-500/10 text-emerald-300" : "bg-amber-500/10 text-amber-300"}`}>
      {ok ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
      {children}
    </span>
  );
}

function HealthCard({ title, icon: Icon, children }: { title: string; icon: typeof Activity; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
      <div className="mb-5 flex items-center gap-3">
        <span className="rounded-xl bg-slate-900 p-3 text-sky-300"><Icon size={20} /></span>
        <h2 className="text-lg font-semibold text-white">{title}</h2>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

function HealthRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3 last:border-0 last:pb-0">
      <span className="text-sm text-slate-400">{label}</span>
      <span className="text-sm font-medium text-slate-100">{value}</span>
    </div>
  );
}

export default function OperationsHealth() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadHealth = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError("");
    try {
      const response = await api.get("/api/operations/health");
      setHealth(response.data.data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível consultar a saúde operacional."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
    const timer = window.setInterval(() => void loadHealth(true), 60_000);
    return () => window.clearInterval(timer);
  }, [loadHealth]);

  const backup = health?.backup;

  return (
    <ManagementLayout
      title="Saúde operacional"
      description="Acompanhe a disponibilidade da API, do banco de dados e a execução dos backups."
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {health ? (
            <StatusPill ok={health.status === "operational"}>
              {health.status === "operational" ? "Sistema operacional" : "Atenção necessária"}
            </StatusPill>
          ) : (
            <span className="text-sm text-slate-400">Status aguardando consulta</span>
          )}
          {health && <span className="text-xs text-slate-500">Verificado em {formatDate(health.checkedAt)}</span>}
        </div>
        <button
          type="button"
          onClick={() => void loadHealth(true)}
          disabled={refreshing || loading}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-900 disabled:opacity-50"
        >
          <RefreshCw size={16} className={refreshing ? "animate-spin" : ""} />
          Atualizar
        </button>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      )}
      {loading && !health && <p className="text-sm text-slate-400">Consultando serviços...</p>}

      {health && (
        <>
          <div className="grid gap-5 xl:grid-cols-2">
            <HealthCard title="Banco de dados" icon={Database}>
              <HealthRow label="Conectividade" value={<StatusPill ok={health.database.status === "available"}>{health.database.status === "available" ? "Disponível" : "Indisponível"}</StatusPill>} />
              <HealthRow label="Última verificação" value={formatDate(health.checkedAt)} />
            </HealthCard>

            <HealthCard title="Backup automático" icon={HardDrive}>
              <HealthRow label="Agendador" value={<StatusPill ok={backup!.schedulerEnabled}>{backup!.schedulerEnabled ? "Ativo" : "Desativado"}</StatusPill>} />
              <HealthRow label="Última execução" value={backup!.status === "running" ? "Em andamento" : backup!.status === "succeeded" ? "Concluída" : backup!.status === "failed" ? "Falhou" : "Sem execução registrada"} />
              <HealthRow label="Último backup bem-sucedido" value={formatDate(backup!.lastSuccessAt)} />
              <HealthRow label="Última falha" value={formatDate(backup!.lastFailureAt)} />
              <HealthRow label="Duração da última execução" value={backup!.durationMs === null ? "—" : `${(backup!.durationMs / 1000).toFixed(1)} s`} />
              <HealthRow label="Tentativa atual/final" value={backup!.attempt ?? "—"} />
            </HealthCard>

            <HealthCard title="Proteção e armazenamento" icon={ShieldCheck}>
              <HealthRow label="Criptografia configurada" value={<StatusPill ok={backup!.encryptionConfigured}>{backup!.encryptionConfigured ? "Configurada" : "Pendente"}</StatusPill>} />
              <HealthRow label="Armazenamento remoto configurado" value={<StatusPill ok={backup!.remoteStorageConfigured}>{backup!.remoteStorageConfigured ? "Configurado" : "Pendente"}</StatusPill>} />
              <HealthRow label="E-mail de alerta configurado" value={<StatusPill ok={backup!.alertEmailConfigured}>{backup!.alertEmailConfigured ? "Configurado" : "Pendente"}</StatusPill>} />
            </HealthCard>

            <HealthCard title="Observabilidade" icon={Clock3}>
              <HealthRow label="Início da última execução" value={formatDate(backup!.lastStartedAt)} />
              <HealthRow label="Fim da última execução" value={formatDate(backup!.lastFinishedAt)} />
              <HealthRow label="Última atualização" value={formatDate(health.checkedAt)} />
              <HealthRow label="Atualização automática" value="A cada 60 segundos" />
            </HealthCard>
          </div>
          <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-950 p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-200"><Mail size={16} /> Observações importantes</div>
            <ul className="list-disc space-y-2 pl-5 text-sm text-slate-400">
              {health.notes.map((note) => <li key={note}>{note}</li>)}
            </ul>
          </div>
        </>
      )}
    </ManagementLayout>
  );
}
