import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CreditCard, Plus, RefreshCw } from "lucide-react";
import ManagementLayout from "../../components/ManagementLayout";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";

type MembershipPlan = {
  id: string;
  name: string;
  price: number | string;
  durationMonths: number;
  active: boolean;
};

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export default function MembershipPlans() {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [durationMonths, setDurationMonths] = useState("1");

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/api/plans");
      const data = response.data?.data;
      if (!Array.isArray(data)) {
        throw new Error("Resposta inválida ao carregar os planos.");
      }
      setPlans(data);
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível carregar os planos."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedPrice = Number(price.replace(",", "."));
    const normalizedDuration = Number(durationMonths);

    if (!name.trim() || name.trim().length < 3) {
      showError("O nome do plano deve ter pelo menos 3 caracteres.");
      return;
    }
    if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
      showError("Informe um preço válido maior que zero.");
      return;
    }
    if (!Number.isInteger(normalizedDuration) || normalizedDuration <= 0) {
      showError("A duração deve ser um número inteiro de meses.");
      return;
    }

    setSaving(true);
    try {
      await api.post("/api/plans", {
        name: name.trim(),
        price: normalizedPrice,
        durationMonths: normalizedDuration,
      });
      showSuccess("Plano cadastrado com sucesso.");
      setName("");
      setPrice("");
      setDurationMonths("1");
      await loadPlans();
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível cadastrar o plano."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ManagementLayout
      title="Planos e mensalidades"
      description="Cadastre planos e consulte as opções disponíveis para matrícula dos alunos."
    >
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-sky-500/10 p-3 text-sky-400">
              <Plus aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-xl font-semibold">Novo plano</h2>
              <p className="text-sm text-slate-400">O plano ficará disponível para novas matrículas.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="plan-name" className="mb-2 block text-sm font-medium text-slate-300">Nome do plano</label>
              <input
                id="plan-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                minLength={3}
                maxLength={80}
                required
                placeholder="Ex.: Musculação mensal"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none transition focus:border-sky-500"
              />
            </div>

            <div>
              <label htmlFor="plan-price" className="mb-2 block text-sm font-medium text-slate-300">Preço (R$)</label>
              <input
                id="plan-price"
                type="number"
                min="0.01"
                step="0.01"
                value={price}
                onChange={(event) => setPrice(event.target.value)}
                required
                placeholder="149,90"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none transition focus:border-sky-500"
              />
            </div>

            <div>
              <label htmlFor="plan-duration" className="mb-2 block text-sm font-medium text-slate-300">Duração (meses)</label>
              <input
                id="plan-duration"
                type="number"
                min="1"
                step="1"
                value={durationMonths}
                onChange={(event) => setDurationMonths(event.target.value)}
                required
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none transition focus:border-sky-500"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus size={18} aria-hidden="true" />
              {saving ? "Salvando..." : "Cadastrar plano"}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold">Planos cadastrados</h2>
              <p className="mt-1 text-sm text-slate-400">{plans.length} plano(s) encontrado(s)</p>
            </div>
            <button
              type="button"
              onClick={() => void loadPlans()}
              disabled={loading}
              aria-label="Atualizar planos"
              className="rounded-lg border border-slate-700 p-2 text-slate-300 transition hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw size={18} aria-hidden="true" />
            </button>
          </div>

          {loading ? (
            <p role="status" className="py-8 text-center text-slate-400">Carregando planos...</p>
          ) : plans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-700 px-5 py-10 text-center">
              <CreditCard className="mx-auto mb-3 text-slate-500" size={30} aria-hidden="true" />
              <p className="font-medium text-white">Nenhum plano cadastrado</p>
              <p className="mt-1 text-sm text-slate-400">Cadastre o primeiro plano para começar a matricular alunos.</p>
            </div>
          ) : (
            <ul className="space-y-3">
              {plans.map((plan) => (
                <li key={plan.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{plan.name}</p>
                    <p className="mt-1 text-sm text-slate-400">
                      {plan.durationMonths} {plan.durationMonths === 1 ? "mês" : "meses"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-emerald-400">{currency.format(Number(plan.price))}</p>
                    <span className={plan.active ? "text-xs text-emerald-400" : "text-xs text-slate-500"}>
                      {plan.active ? "Ativo" : "Inativo"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-5 border-t border-slate-800 pt-4 text-xs leading-relaxed text-slate-500">
            Os planos são cadastrados como ativos pelo backend e podem ser selecionados na matrícula. A edição e desativação ainda não estão disponíveis nesta tela.
          </p>
        </section>
      </div>
    </ManagementLayout>
  );
}
