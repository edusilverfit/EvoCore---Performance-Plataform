import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, CreditCard, Pencil, Plus, RefreshCw, X } from "lucide-react";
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

type PlanForm = { name: string; price: string; durationMonths: string };

const emptyForm: PlanForm = { name: "", price: "", durationMonths: "1" };
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function MembershipPlans() {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<PlanForm>(emptyForm);
  const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/api/plans");
      if (!Array.isArray(response.data?.data)) throw new Error("Resposta inválida ao carregar os planos.");
      setPlans(response.data.data);
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível carregar os planos."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadPlans(); }, [loadPlans]);

  function startEditing(plan: MembershipPlan) {
    setEditingPlan(plan);
    setForm({
      name: plan.name,
      price: String(plan.price),
      durationMonths: String(plan.durationMonths),
    });
  }

  function resetForm() {
    setEditingPlan(null);
    setForm(emptyForm);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = form.name.trim();
    const price = Number(form.price.replace(",", "."));
    const durationMonths = Number(form.durationMonths);

    if (name.length < 3) return showError("O nome do plano deve ter pelo menos 3 caracteres.");
    if (!Number.isFinite(price) || price <= 0) return showError("Informe um preço válido maior que zero.");
    if (!Number.isInteger(durationMonths) || durationMonths <= 0) return showError("A duração deve ser um número inteiro de meses.");

    setSaving(true);
    try {
      const payload = { name, price, durationMonths };
      if (editingPlan) {
        await api.patch(`/api/plans/${editingPlan.id}`, payload);
        showSuccess("Plano atualizado. As matrículas existentes foram preservadas.");
      } else {
        await api.post("/api/plans", payload);
        showSuccess("Plano cadastrado com sucesso.");
      }
      resetForm();
      await loadPlans();
    } catch (error) {
      showError(getErrorMessage(error, editingPlan ? "Não foi possível atualizar o plano." : "Não foi possível cadastrar o plano."));
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(plan: MembershipPlan) {
    const active = !plan.active;
    setSaving(true);
    try {
      await api.patch(`/api/plans/${plan.id}/status`, { active });
      showSuccess(active ? "Plano ativado para novas matrículas." : "Plano desativado para novas matrículas.");
      await loadPlans();
    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível alterar o status do plano."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <ManagementLayout title="Planos e mensalidades" description="Gerencie os planos disponíveis para novas matrículas.">
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
          <div className="mb-6 flex items-center gap-3">
            <div className="rounded-xl bg-sky-500/10 p-3 text-sky-400">{editingPlan ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />}</div>
            <div>
              <h2 className="text-xl font-semibold">{editingPlan ? "Editar plano" : "Novo plano"}</h2>
              <p className="text-sm text-slate-400">Alterações comerciais valem somente para novas matrículas.</p>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label htmlFor="plan-name" className="mb-2 block text-sm font-medium text-slate-300">Nome do plano</label>
              <input id="plan-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} minLength={3} maxLength={80} required placeholder="Ex.: Musculação mensal" className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-sky-500" />
            </div>
            <div>
              <label htmlFor="plan-price" className="mb-2 block text-sm font-medium text-slate-300">Preço (R$)</label>
              <input id="plan-price" type="number" min="0.01" step="0.01" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required placeholder="149.90" className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-sky-500" />
            </div>
            <div>
              <label htmlFor="plan-duration" className="mb-2 block text-sm font-medium text-slate-300">Duração (meses)</label>
              <input id="plan-duration" type="number" min="1" step="1" value={form.durationMonths} onChange={(e) => setForm({ ...form, durationMonths: e.target.value })} required className="w-full rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-white outline-none focus:border-sky-500" />
            </div>
            <div className="flex gap-3">
              <button type="submit" disabled={saving} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:opacity-60">
                <Check size={18} aria-hidden="true" />{saving ? "Salvando..." : editingPlan ? "Salvar alterações" : "Cadastrar plano"}
              </button>
              {editingPlan && <button type="button" onClick={resetForm} className="rounded-xl border border-slate-700 px-4 text-slate-300 hover:bg-slate-800" aria-label="Cancelar edição"><X size={18} /></button>}
            </div>
          </form>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
          <div className="mb-6 flex items-center justify-between gap-4">
            <div><h2 className="text-xl font-semibold">Planos cadastrados</h2><p className="mt-1 text-sm text-slate-400">{plans.length} plano(s) encontrado(s)</p></div>
            <button type="button" onClick={() => void loadPlans()} disabled={loading} aria-label="Atualizar planos" className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"><RefreshCw size={18} aria-hidden="true" /></button>
          </div>
          {loading ? <p role="status" className="py-8 text-center text-slate-400">Carregando planos...</p> :
            plans.length === 0 ? <div className="rounded-xl border border-dashed border-slate-700 px-5 py-10 text-center"><CreditCard className="mx-auto mb-3 text-slate-500" size={30} aria-hidden="true" /><p className="font-medium text-white">Nenhum plano cadastrado</p><p className="mt-1 text-sm text-slate-400">Cadastre o primeiro plano para começar a matricular alunos.</p></div> :
            <ul className="space-y-3">{plans.map((plan) => (
              <li key={plan.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                <div className="min-w-0"><p className="font-semibold text-white">{plan.name}</p><p className="mt-1 text-sm text-slate-400">{plan.durationMonths} {plan.durationMonths === 1 ? "mês" : "meses"}</p></div>
                <div className="flex items-center gap-4">
                  <div className="text-right"><p className="font-bold text-emerald-400">{currency.format(Number(plan.price))}</p><span className={plan.active ? "text-xs text-emerald-400" : "text-xs text-slate-500"}>{plan.active ? "Ativo" : "Inativo"}</span></div>
                  <button type="button" onClick={() => startEditing(plan)} disabled={saving} aria-label={`Editar ${plan.name}`} className="rounded-lg border border-slate-700 p-2 text-slate-300 hover:bg-slate-800 disabled:opacity-50"><Pencil size={16} /></button>
                  <button type="button" onClick={() => void toggleStatus(plan)} disabled={saving} aria-label={plan.active ? `Desativar ${plan.name}` : `Ativar ${plan.name}`} className={plan.active ? "rounded-lg border border-amber-900 px-3 py-2 text-xs text-amber-300 hover:bg-amber-950" : "rounded-lg border border-emerald-900 px-3 py-2 text-xs text-emerald-300 hover:bg-emerald-950"}>{plan.active ? "Desativar" : "Ativar"}</button>
                </div>
              </li>
            ))}</ul>}
          <p className="mt-5 border-t border-slate-800 pt-4 text-xs leading-relaxed text-slate-500">Desativar um plano impede novas matrículas, sem cancelar matrículas ativas ou alterar parcelas já geradas.</p>
        </section>
      </div>
    </ManagementLayout>
  );
}
