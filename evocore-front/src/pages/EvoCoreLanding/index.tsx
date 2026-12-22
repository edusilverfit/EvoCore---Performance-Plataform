import { useEffect } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, BarChart3, CalendarCheck, ClipboardList, Dumbbell, Users, Wallet } from "lucide-react";

const features = [
  { icon: Users, title: "Alunos e matrículas", text: "Organize cadastros, planos e matrículas da academia." },
  { icon: Dumbbell, title: "Treinos", text: "Prescreva exercícios e acompanhe registros de sessões e desempenho." },
  { icon: Activity, title: "Avaliações físicas", text: "Consulte avaliações e acompanhe a evolução dos indicadores." },
  { icon: CalendarCheck, title: "Frequência", text: "Registre check-ins e consulte o histórico de presença." },
  { icon: Wallet, title: "Financeiro", text: "Acompanhe cobranças, recebimentos e mensalidades em aberto." },
  { icon: ClipboardList, title: "Portal do aluno", text: "Ofereça acesso aos treinos, avaliações e registros do próprio aluno." },
];

const questions = [
  ["Quanto custa?", "A assinatura EvoCore custa R$ 350,00 por mês, com vencimento no dia 10."],
  ["Como a academia paga?", "O responsável consulta a fatura e pode pagar por Pix. Links de crédito e débito dependem de disponibilização pelo responsável comercial."],
  ["Como começo?", "Selecione Cadastrar academia, informe os dados solicitados e organize os primeiros cadastros no painel."],
  ["O aluno tem acesso próprio?", "Sim. O portal reúne os registros do aluno, incluindo treinos, avaliações, frequência e histórico financeiro."],
];

export default function EvoCoreLanding() {
  useEffect(() => {
    const previous = document.title;
    const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const previousDescription = description?.content;
    document.title = "EvoCore | Gestão para academias";
    if (description) description.content = "Conheça o EvoCore para academias. Organize alunos, matrículas, treinos, avaliações, frequência e financeiro por R$ 350 ao mês.";
    return () => {
      document.title = previous;
      if (description && previousDescription !== undefined) description.content = previousDescription;
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <a href="#inicio" className="text-2xl font-black tracking-[0.18em] text-white">EVO<span className="text-sky-400">CORE</span></a>
          <nav aria-label="Navegação comercial" className="flex flex-wrap items-center gap-4 text-sm font-medium">
            <a href="#recursos" className="text-slate-300 hover:text-white">Recursos</a>
            <a href="#preco" className="text-slate-300 hover:text-white">Preço</a>
            <Link to="/login" className="text-sky-300 hover:text-white">Entrar</Link>
          </nav>
        </div>
      </header>
      <section id="inicio" className="bg-gradient-to-br from-sky-950/70 via-slate-950 to-slate-950">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-[1.2fr_0.8fr] md:py-24">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-sky-400">EvoCore para academias</p>
            <p className="mt-3 text-base font-semibold text-sky-300">A gestão que move sua academia.</p>
            <h1 className="mt-4 text-4xl font-black leading-tight text-white sm:text-6xl">A rotina da sua academia em um só lugar.</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-slate-300">Gerencie alunos, matrículas, treinos, avaliações e mensalidades com o EvoCore. Sua equipe acompanha a operação e o aluno consulta seus registros no portal.</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/register-gym" className="inline-flex items-center gap-2 rounded-xl bg-sky-400 px-5 py-3 font-bold text-slate-950 hover:bg-sky-300">Cadastrar academia <ArrowRight size={19} /></Link>
              <a href="#recursos" className="rounded-xl border border-slate-700 px-5 py-3 font-semibold text-slate-200 hover:border-sky-400">Conhecer recursos</a>
            </div>
          </div>
          <aside aria-label="Exemplo ilustrativo do painel" className="rounded-3xl border border-sky-800/60 bg-slate-900 p-6 shadow-2xl shadow-sky-950">
            <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
              <BarChart3 className="text-sky-400" />
              <div><p className="font-bold text-white">Painel da academia</p><p className="text-xs text-slate-400">Visão ilustrativa</p></div>
            </div>
            <div className="mt-5 space-y-3">
              {["Alunos e matrículas", "Treinos e avaliações", "Frequência e financeiro"].map((label, index) => (
                <div key={label} className="rounded-xl bg-slate-800/80 p-4">
                  <p className="text-sm font-semibold text-slate-200">{label}</p>
                  <div className="mt-3 h-2 rounded-full bg-slate-700"><div className="h-2 rounded-full bg-sky-400" style={{ width: `${86 - index * 15}%` }} /></div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </section>
      <section id="recursos" className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-3xl font-bold text-white">Recursos para a operação</h2>
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <article key={title} className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <Icon className="text-sky-400" size={25} />
              <h3 className="mt-4 text-lg font-bold text-white">{title}</h3>
              <p className="mt-2 leading-relaxed text-slate-400">{text}</p>
            </article>
          ))}
        </div>
      </section>
      <section id="preco" className="border-y border-slate-800 bg-slate-900/50">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <div className="max-w-xl rounded-3xl border border-sky-800 bg-slate-900 p-7">
            <h2 className="text-2xl font-bold text-white">Assinatura EvoCore</h2>
            <p className="mt-4 text-4xl font-black text-sky-300">R$ 350,00 <span className="text-base font-medium text-slate-400">/ mês</span></p>
            <p className="mt-3 text-slate-300">Vencimento no dia 10. Consulte a fatura da academia para ver as formas de pagamento disponíveis.</p>
            <Link to="/register-gym" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-sky-400 px-5 py-3 font-bold text-slate-950 hover:bg-sky-300">Cadastrar academia <ArrowRight size={19} /></Link>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-3xl font-bold text-white">Perguntas frequentes</h2>
        <div className="mt-6 max-w-3xl space-y-3">
          {questions.map(([question, answer]) => (
            <details key={question} className="rounded-xl border border-slate-800 bg-slate-900 p-4">
              <summary className="cursor-pointer font-semibold text-white">{question}</summary>
              <p className="mt-3 leading-relaxed text-slate-300">{answer}</p>
            </details>
          ))}
        </div>
      </section>
      <footer className="border-t border-slate-800 px-5 py-6 text-center text-sm text-slate-500">EvoCore · Performance Intelligence</footer>
    </main>
  );
}
