import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Dumbbell, ShieldCheck } from "lucide-react";
import { api } from "../../services/api";

type OnboardingResponse = {
  token: string;
  user: { id: string; name: string; email: string; role: string };
  gym: { id: string; name: string; slug: string };
};

export default function GymRegistration() {
  const navigate = useNavigate();
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [gymName, setGymName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    if (new TextEncoder().encode(password).length > 72) {
      setError("A senha deve conter no máximo 72 bytes.");
      return;
    }

    setLoading(true);
    try {
      const response = await api.post<{ success: boolean; data: OnboardingResponse }>(
        "/auth/register-gym",
        { ownerName, email, password, gymName }
      );
      const result = response.data?.data;

      if (!result?.token || !result.user || !result.gym?.id) {
        throw new Error("Não foi possível concluir o cadastro. Resposta inválida do servidor.");
      }

      localStorage.setItem("token", result.token);
      localStorage.setItem("user", JSON.stringify(result.user));
      localStorage.setItem("activeGymId", result.gym.id);
      localStorage.setItem("activeGym", JSON.stringify(result.gym));
      navigate("/gym-profile", { replace: true });
    } catch (requestError) {
      const err = requestError as {
        response?: { data?: { message?: string; error?: string } };
      };
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        (requestError instanceof Error ? requestError.message : "Erro ao criar sua academia.")
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10 text-white">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[520px] w-[520px] rounded-full bg-sky-500/15 blur-[160px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[480px] w-[480px] rounded-full bg-emerald-500/10 blur-[160px]" />

      <section className="relative z-10 w-full max-w-xl rounded-3xl border border-slate-700/80 bg-slate-900/90 p-7 shadow-2xl shadow-black/40 backdrop-blur-xl sm:p-10">
        <Link to="/login" className="mb-8 inline-flex items-center gap-2 text-sm text-slate-400 transition hover:text-white">
          <ArrowLeft size={16} /> Voltar para o login
        </Link>

        <div className="mb-7 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <Dumbbell size={25} />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.25em] text-sky-400">EvoCore</p>
            <h1 className="text-2xl font-bold sm:text-3xl">Cadastre sua academia</h1>
          </div>
        </div>

        <p className="mb-7 text-sm leading-6 text-slate-400">
          Crie sua conta de proprietário e comece a organizar a gestão da sua academia em um só lugar.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}

          <div>
            <label htmlFor="gym-name" className="mb-1.5 block text-sm font-medium text-slate-300">Nome da academia</label>
            <input id="gym-name" value={gymName} onChange={(e) => setGymName(e.target.value)} required minLength={2} maxLength={120} disabled={loading} autoComplete="organization" placeholder="Ex.: Evo Fitness" className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400" />
          </div>

          <div>
            <label htmlFor="owner-name" className="mb-1.5 block text-sm font-medium text-slate-300">Nome do responsável</label>
            <input id="owner-name" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required minLength={3} maxLength={120} disabled={loading} autoComplete="name" placeholder="Seu nome completo" className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400" />
          </div>

          <div>
            <label htmlFor="owner-email" className="mb-1.5 block text-sm font-medium text-slate-300">E-mail</label>
            <input id="owner-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} disabled={loading} autoComplete="email" placeholder="voce@exemplo.com" className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="owner-password" className="mb-1.5 block text-sm font-medium text-slate-300">Senha</label>
              <input id="owner-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} disabled={loading} autoComplete="new-password" placeholder="Mínimo 8 caracteres" className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400" />
            </div>
            <div>
              <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium text-slate-300">Confirmar senha</label>
              <input id="confirm-password" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required minLength={8} disabled={loading} autoComplete="new-password" placeholder="Repita a senha" className="w-full rounded-xl border border-slate-700 bg-slate-800/90 px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-sky-400" />
            </div>
          </div>

          <button type="submit" disabled={loading} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 px-5 py-3.5 font-bold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? "Criando sua academia..." : "Criar conta e academia"}
          </button>
        </form>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs leading-5 text-slate-400">
          <ShieldCheck size={18} className="mt-0.5 shrink-0 text-emerald-400" />
          <p>Seus dados são protegidos. Sua conta será criada como administradora da academia cadastrada.</p>
        </div>

        <p className="mt-6 text-center text-sm text-slate-500">
          Já possui uma conta? <Link to="/login" className="font-semibold text-sky-400 hover:text-sky-300">Entrar</Link>
        </p>
      </section>
    </main>
  );
}
