import { useCallback, useEffect, useState } from "react";
import {
  ClipboardList,
  Check,
  X,
  RefreshCw,
  Mail,
  User,
  CalendarDays,
  Loader2,
} from "lucide-react";

import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

type RegistrationRequest = {
  id: string;
  name: string;
  email: string;
  specialty: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
  reviewedAt: string | null;
};

function statusLabel(status: RegistrationRequest["status"]) {
  if (status === "APPROVED") return "Aprovada";
  if (status === "REJECTED") return "Rejeitada";
  return "Pendente";
}

function statusStyle(status: RegistrationRequest["status"]) {
  if (status === "APPROVED") {
    return "bg-emerald-500/15 text-emerald-300";
  }

  if (status === "REJECTED") {
    return "bg-rose-500/15 text-rose-300";
  }

  return "bg-amber-500/15 text-amber-300";
}

export default function InstructorRequests() {
  const [requests, setRequests] = useState<RegistrationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await api.get(
        "/api/instructor-registration-requests"
      );

      if (!Array.isArray(response.data?.data)) {
        throw new Error("Resposta inválida ao carregar solicitações.");
      }

      setRequests(response.data.data);
    } catch (err) {
      const message = getErrorMessage(
        err,
        "Não foi possível carregar as solicitações."
      );

      setError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchRequests();
  }, [fetchRequests]);

  async function handleApprove(request: RegistrationRequest) {
    const confirmed = window.confirm(
      `Deseja aprovar o cadastro de ${request.name}?\n\nUm convite será enviado para ${request.email}.`
    );

    if (!confirmed) return;

    setProcessingId(request.id);

    try {
      await api.patch(
        `/api/instructor-registration-requests/${request.id}/approve`
      );

      showSuccess("Solicitação aprovada e convite enviado por e-mail.");
      await fetchRequests();
    } catch (err) {
      showError(
        getErrorMessage(
          err,
          "Não foi possível aprovar a solicitação."
        )
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function handleReject(request: RegistrationRequest) {
    const confirmed = window.confirm(
      `Deseja realmente rejeitar a solicitação de ${request.name}?`
    );

    if (!confirmed) return;

    setProcessingId(request.id);

    try {
      await api.patch(
        `/api/instructor-registration-requests/${request.id}/reject`
      );

      showSuccess("Solicitação rejeitada com sucesso.");
      await fetchRequests();
    } catch (err) {
      showError(
        getErrorMessage(
          err,
          "Não foi possível rejeitar a solicitação."
        )
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function handleResendInvitation(request: RegistrationRequest) {
    const confirmed = window.confirm(
      `Deseja gerar e enviar um novo convite para ${request.email}? O convite anterior será invalidado.`
    );

    if (!confirmed) return;

    setProcessingId(request.id);

    try {
      await api.patch(
        `/api/instructor-registration-requests/${request.id}/resend-invitation`
      );

      showSuccess("Novo convite enviado com sucesso!");

      await fetchRequests();
    } catch (err) {
      showError(
        getErrorMessage(
          err,
          "Não foi possível reenviar o convite."
        )
      );
    } finally {
      setProcessingId(null);
    }
  }

  const pendingCount = requests.filter(
    (request) => request.status === "PENDING"
  ).length;

  return (
    <ManagementLayout
      title="Solicitações de Professores"
      description="Gerencie os pedidos de cadastro de novos professores no EvoCore."
    >
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <ClipboardList size={22} />
            </div>

            <div>
              <p className="text-sm text-slate-400">
                Solicitações pendentes
              </p>
              <p className="text-2xl font-bold text-white">
                {pendingCount}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
              <User size={22} />
            </div>

            <div>
              <p className="text-sm text-slate-400">
                Total de solicitações
              </p>
              <p className="text-2xl font-bold text-white">
                {requests.length}
              </p>
            </div>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-950 p-5 md:p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              Solicitações recebidas
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              Analise os pedidos de cadastro dos professores.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void fetchRequests()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? "animate-spin" : ""}
            />
            Atualizar
          </button>
        </div>

        {error ? (
          <div
            role="alert"
            className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-200"
          >
            <p>{error}</p>

            <button
              type="button"
              onClick={() => void fetchRequests()}
              className="mt-3 font-semibold underline"
            >
              Tentar novamente
            </button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center gap-3 py-12 text-slate-400">
            <Loader2 size={20} className="animate-spin" />
            Carregando solicitações...
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-10 text-center">
            <ClipboardList
              size={36}
              className="mx-auto mb-3 text-slate-600"
            />
            <p className="font-semibold text-white">
              Nenhuma solicitação encontrada
            </p>
            <p className="mt-1 text-sm text-slate-400">
              Quando alguém solicitar cadastro como professor, o pedido aparecerá aqui.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {requests.map((request) => {
              const processing = processingId === request.id;
              const pending = request.status === "PENDING";

              return (
                <article
                  key={request.id}
                  className="rounded-xl border border-slate-800 bg-slate-900 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h3 className="text-lg font-bold text-white">
                        {request.name}
                      </h3>

                      <div className="mt-2 space-y-2 text-sm text-slate-400">
                        <p className="flex items-center gap-2">
                          <Mail size={15} />
                          {request.email}
                        </p>

                        <p className="flex items-center gap-2">
                          <User size={15} />
                          Especialidade: {request.specialty}
                        </p>

                        <p className="flex items-center gap-2">
                          <CalendarDays size={15} />
                          Solicitação em{" "}
                          {new Date(request.createdAt).toLocaleDateString(
                            "pt-BR"
                          )}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ${statusStyle(request.status)}`}
                    >
                      {statusLabel(request.status)}
                    </span>
                  </div>

                  {pending && (
                    <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-800 pt-4">
                      <button
                        type="button"
                        onClick={() => void handleApprove(request)}
                        disabled={processing}
                        className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {processing ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <Check size={16} />
                        )}
                        Aprovar e enviar convite
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleReject(request)}
                        disabled={processing}
                        className="inline-flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-semibold text-rose-300 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <X size={16} />
                        Rejeitar
                      </button>

                    </div>
                  )}

                  {request.status === "APPROVED" && (
                    <div className="mt-5 border-t border-slate-800 pt-4">
                      <button
                        type="button"
                        onClick={() => void handleResendInvitation(request)}
                        disabled={processing}
                        className="inline-flex items-center gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm font-semibold text-sky-300 transition hover:bg-sky-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {processing ? (
                          <Loader2 size={16} className="animate-spin" />
                        ) : (
                          <Mail size={16} />
                        )}
                        Reenviar convite
                      </button>
                    </div>
                  )}

                  {!pending && request.reviewedAt && (
                    <p className="mt-4 border-t border-slate-800 pt-3 text-xs text-slate-500">
                      Analisada em{" "}
                      {new Date(request.reviewedAt).toLocaleDateString(
                        "pt-BR"
                      )}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </ManagementLayout>
  );
}