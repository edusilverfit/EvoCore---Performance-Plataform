import { useEffect, useState } from "react";
import PaymentMethodSelect, { type EnrollmentPaymentMethod } from "./PaymentMethodSelect";
import { api } from "../services/api";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";
import type { StudentOption } from "../hooks/useStudents";

type MembershipPlan = {
  id: string;
  name: string;
  price: number | string;
  durationMonths: number;
  active: boolean;
};

type Props = {
  student: StudentOption;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
};

function formatCurrency(value: number | string) {
  return Number(value).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

export default function EnrollmentModal({ student, onClose, onSuccess }: Props) {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [planId, setPlanId] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<EnrollmentPaymentMethod | "">("");
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.get("/api/plans")
      .then((response) => {
        const records = response.data?.data;
        if (!Array.isArray(records)) {
          throw new Error("Resposta inválida ao carregar os planos.");
        }
        if (active) {
          const available = records.filter((plan: MembershipPlan) => plan.active);
          setPlans(available);
          setPlanId(available[0]?.id ?? "");
        }
      })
      .catch((err: unknown) => {
        if (active) setError(getErrorMessage(err, "Não foi possível carregar os planos."));
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });

    return () => { active = false; };
  }, []);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!planId || !paymentMethod || saving) return;

    setSaving(true);
    setError("");

    try {
      await api.post("/api/enrollments", {
        studentId: student.id,
        planId,
        paymentMethod,
      });
      showSuccess("Matrícula criada e parcelas geradas com sucesso.");
      await onSuccess();
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível criar a matrícula.");
      setError(message);
      showError(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="enrollment-title"
        className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl"
      >
        <h2 id="enrollment-title" className="text-2xl font-bold text-white">
          Matricular aluno
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          Selecione um plano para {student.user?.name ?? "este aluno"}.
          As parcelas serão geradas automaticamente.
        </p>

        {loadingPlans ? (
          <p className="mt-6 text-sm text-slate-400">Carregando planos...</p>
        ) : plans.length === 0 ? (
          <p className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            Nenhum plano ativo foi encontrado. Cadastre ou ative um plano antes de matricular o aluno.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-5">
            <label className="block">
              <span className="mb-2 block text-sm font-medium text-slate-300">Plano</span>
              <select
                required
                value={planId}
                onChange={(event) => setPlanId(event.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white"
              >
                {plans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.name} · {formatCurrency(plan.price)} · {plan.durationMonths} {plan.durationMonths === 1 ? "mês" : "meses"}
                  </option>
                ))}
              </select>
            </label>
            <PaymentMethodSelect value={paymentMethod} onChange={setPaymentMethod} />
            {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="rounded-xl bg-slate-700 px-4 py-3 text-white disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || !planId || !paymentMethod}
                className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-white hover:bg-sky-400 disabled:cursor-wait disabled:opacity-50"
              >
                {saving ? "Criando matrícula..." : "Confirmar matrícula"}
              </button>
            </div>
          </form>
        )}

        {!loadingPlans && plans.length === 0 && (
          <div className="mt-5 flex justify-end">
            <button type="button" onClick={onClose} className="rounded-xl bg-slate-700 px-4 py-3 text-white">
              Fechar
            </button>
          </div>
        )}
        {error && plans.length === 0 && (
          <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>
        )}
      </section>
    </div>
  );
}
