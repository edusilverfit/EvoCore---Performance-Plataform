import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Dumbbell, MapPin, Phone, Globe, Share2 } from "lucide-react";
import { api } from "../../services/api";

type PublicPlan = { id: string; name: string; price: number | string; durationMonths: number };
type PublicGym = {
  name: string;
  slug: string;
  description: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  instagram: string | null;
  membershipPlans: PublicPlan[];
};

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function PublicGymPage() {
  const { slug = "" } = useParams();
  const [gym, setGym] = useState<PublicGym | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [duration, setDuration] = useState("all");
  const [shareStatus, setShareStatus] = useState<"idle" | "copied" | "manual">("idle");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setDuration("all");
    setError("");
    setShareStatus("idle");
    api.get<{ success: boolean; data: PublicGym }>(`/api/gyms/public/${encodeURIComponent(slug)}`)
      .then(({ data }) => { if (active) setGym(data.data); })
      .catch((requestError) => {
        const err = requestError as { response?: { data?: { message?: string } } };
        if (active) setError(err.response?.data?.message || "Não foi possível localizar esta academia.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  if (loading) return <main className="grid min-h-screen place-items-center bg-slate-950 text-slate-300"><p role="status">Carregando academia...</p></main>;
  if (error || !gym) return <main className="grid min-h-screen place-items-center bg-slate-950 px-5 text-center text-white"><div><h1 className="text-3xl font-bold">Academia não encontrada</h1><p role="alert" className="mt-3 text-slate-400">{error || "Confira o endereço e tente novamente."}</p><Link to="/" className="mt-6 inline-block text-sky-400">Voltar ao início</Link></div></main>;

  const location = [gym.address, gym.city, gym.state, gym.postalCode].filter(Boolean).join(", ");
  const publicUrl = new URL(`/academia/${encodeURIComponent(gym.slug)}`, window.location.origin).toString();
  const durations = [...new Set(gym.membershipPlans.map((plan) => plan.durationMonths))].sort((a, b) => a - b);
  const visiblePlans = duration === "all" ? gym.membershipPlans : gym.membershipPlans.filter((plan) => String(plan.durationMonths) === duration);

  async function sharePage() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setShareStatus("copied");
    } catch {
      setShareStatus("manual");
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <header className="border-b border-slate-800 bg-slate-900/70">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5">
          <Link to={`/academia/${gym.slug}`} className="flex items-center gap-3 text-xl font-bold">
            <span className="rounded-xl bg-sky-500/10 p-2 text-sky-400"><Dumbbell size={24} /></span>{gym.name}
          </Link>
          <Link to="/login" className="text-sm text-slate-300 hover:text-white">Área do aluno</Link>
        </div>
      </header>

      <section className="border-b border-slate-800 bg-gradient-to-br from-sky-950/60 via-slate-950 to-slate-950">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:py-28">
          <p className="mb-4 text-sm font-semibold uppercase tracking-[0.25em] text-sky-400">Sua próxima evolução começa aqui</p>
          <h1 className="max-w-3xl text-4xl font-black tracking-tight sm:text-6xl">{gym.name}</h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-slate-300">{gym.description || "Conheça nossos planos e faça parte da nossa comunidade."}</p>
          <div className="mt-9 flex flex-wrap gap-3">
            <a href="#planos" className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-6 py-3 font-bold text-slate-950 transition hover:bg-sky-400">Conhecer planos <ArrowRight size={18} /></a>
            <button type="button" onClick={() => void sharePage()} className="inline-flex items-center gap-2 rounded-xl border border-slate-700 px-6 py-3 font-semibold text-slate-200 hover:bg-slate-900">
              <Share2 size={18} aria-hidden="true" /> Copiar link da academia
            </button>
          </div>
          {shareStatus === "copied" && <p role="status" className="mt-3 text-sm text-emerald-300">Link copiado.</p>}
          {shareStatus === "manual" && <label className="mt-3 block text-sm text-slate-300">Copie o endereço da academia
            <input readOnly value={publicUrl} onFocus={(event) => event.target.select()}
              className="mt-1 block w-full max-w-lg rounded-lg border border-slate-700 bg-slate-900 p-3 text-white" />
          </label>}
        </div>
      </section>

      <section id="planos" className="mx-auto max-w-6xl px-5 py-16 sm:py-20">
        <div className="mb-10 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-sky-400">Matrículas abertas</p>
          <h2 className="mt-3 text-3xl font-bold sm:text-4xl">Escolha seu plano</h2>
          <p className="mt-3 text-slate-400">Planos disponibilizados por {gym.name}.</p>
        </div>

        {gym.membershipPlans.length === 0 ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-10 text-center">
            <h3 className="text-xl font-semibold">Novos planos em breve</h3>
            <p className="mt-2 text-slate-400">Entre em contato com a academia para saber mais.</p>
          </div>
        ) : (
          <>
          {durations.length > 1 && <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
            <label className="text-sm text-slate-300">Duração do plano
              <select value={duration} onChange={(event) => setDuration(event.target.value)}
                className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 p-3 text-white">
                <option value="all">Todas as durações</option>
                {durations.map((months) => <option key={months} value={months}>{months} {months === 1 ? "mês" : "meses"}</option>)}
              </select>
            </label>
            <p role="status" className="text-sm text-slate-400">{visiblePlans.length} {visiblePlans.length === 1 ? "plano disponível" : "planos disponíveis"}</p>
          </div>}
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {visiblePlans.map((plan) => (
              <article key={plan.id} className="flex flex-col rounded-2xl border border-slate-800 bg-slate-900/70 p-7 shadow-xl shadow-black/10">
                <div className="flex items-center gap-3"><span className="rounded-xl bg-sky-500/10 p-3 text-sky-400"><Dumbbell size={22} /></span><h3 className="text-xl font-semibold">{plan.name}</h3></div>
                <p className="mt-7 text-3xl font-bold">{currency.format(Number(plan.price))}</p>
                <p className="mt-2 text-sm text-slate-400">{plan.durationMonths} {plan.durationMonths === 1 ? "mês" : "meses"}</p>
                <p className="my-6 flex items-center gap-2 text-sm text-slate-300"><CheckCircle2 size={17} className="text-emerald-400" />Plano ativo para novas matrículas</p>
                <Link to={`/academia/${gym.slug}/cadastro?planId=${encodeURIComponent(plan.id)}`} className="mt-auto flex items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400">Criar conta de aluno <ArrowRight size={18} /></Link>
              </article>
            ))}
          </div>
          </>
        )}
      </section>

      <footer className="border-t border-slate-800 bg-slate-900/50">
        <div className="mx-auto grid max-w-6xl gap-5 px-5 py-10 text-sm text-slate-400 sm:grid-cols-2">
          <div><h2 className="text-lg font-bold text-white">{gym.name}</h2>{location && <p className="mt-3 flex items-start gap-2"><MapPin size={17} className="mt-0.5 shrink-0" />{location}</p>}</div>
          <div className="flex flex-col gap-3 sm:items-end">
            {gym.phone && <a href={`tel:${gym.phone.replace(/[^0-9+]/g, "")}`} className="flex items-center gap-2 hover:text-white"><Phone size={16} />{gym.phone}</a>}
            {gym.website && <a href={gym.website} target="_blank" rel="noreferrer" className="flex items-center gap-2 hover:text-white"><Globe size={16} />Site oficial</a>}
            {gym.instagram && <span className="flex items-center gap-2"><span aria-hidden="true">@</span>{gym.instagram}</span>}
            {gym.email && <a href={`mailto:${gym.email}`} className="hover:text-white">{gym.email}</a>}
          </div>
        </div>
        <p className="pb-6 text-center text-xs text-slate-600">Página de matrícula gerenciada pelo EvoCore.</p>
      </footer>
    </main>
  );
}
