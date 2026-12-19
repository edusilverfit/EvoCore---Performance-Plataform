import { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Dumbbell } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "../../services/api";

type MembershipPlan = {
  id: string;
  name: string;
  price: number | string;
  durationMonths: number;
};

const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export default function PublicMembershipPlans() {
  const [plans, setPlans] = useState<MembershipPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    api.get<{ data: MembershipPlan[] }>("/api/plans/public")
      .then(({ data }) => {
        if (active) setPlans(data.data);
      })
      .catch(() => {
        if (active) setError("Não foi possível carregar os planos agora. Tente novamente em instantes.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-12 text-white">
      <div className="mx-auto max-w-6xl">
        <header className="mb-14 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 text-xl font-bold tracking-tight">
            <span className="rounded-xl bg-sky-500/10 p-2 text-sky-400"><Dumbbell size={24} /></span>
            EvoCore
          </Link>
          <Link to="/" className="text-sm font-medium text-slate-300 transition hover:text-white">Já tenho uma conta</Link>
        </header>

        <section className="mx-auto mb-12 max-w-3xl text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-sky-400">Comece sua evolução</p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Escolha o plano ideal para você</h1>
          <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-400">
            Conheça as opções disponíveis e encontre o melhor caminho para alcançar seus objetivos.
          </p>
        </section>

        {loading ? (
          <p role="status" className="py-16 text-center text-slate-400">Carregando planos disponíveis...</p>
        ) : error ? (
          <p role="alert" className="mx-auto max-w-xl rounded-xl border border-rose-500/30 bg-rose-500/10 p-5 text-center text-rose-200">{error}</p>
        ) : plans.length === 0 ? (
          <div className="mx-auto max-w-xl rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center">
            <p className="text-lg font-semibold">Nenhum plano disponível no momento</p>
            <p className="mt-2 text-sm text-slate-400">Volte em breve para conferir as novidades.</p>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {plans.map((plan) => (
              <article key={plan.id} className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-7 shadow-xl shadow-black/10">
                <div className="mb-6 flex items-center gap-3">
                  <span className="rounded-xl bg-sky-500/10 p-3 text-sky-400"><Dumbbell size={22} /></span>
                  <h2 className="text-xl font-semibold">{plan.name}</h2>
                </div>
                <p className="text-3xl font-bold text-white">{currency.format(Number(plan.price))}</p>
                <p className="mt-2 text-sm text-slate-400">{plan.durationMonths} {plan.durationMonths === 1 ? "mês" : "meses"} de duração</p>
                <div className="my-7 h-px bg-slate-800" />
                <p className="mb-6 flex items-center gap-2 text-sm text-slate-300">
                  <CheckCircle2 size={17} className="shrink-0 text-emerald-400" />
                  Plano ativo para novas matrículas
                </p>
                <Link
                  to="/student-registration"
                  className="mt-auto flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  Criar conta de aluno <ArrowRight size={18} />
                </Link>
              </article>
            ))}
          </div>
        )}

        <footer className="mt-16 text-center text-xs text-slate-500">
          EvoCore · Plataforma de performance e gestão fitness
        </footer>
      </div>
    </main>
  );
}
