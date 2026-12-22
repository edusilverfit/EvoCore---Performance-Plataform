import Logo from "../../components/Logo";
import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../../services/api";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const response = await api.post("/auth/login", { email, password });
      const data = response.data;

      if (!data.token || !data.user) {
        throw new Error("Resposta inválida do servidor");
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      const destination =
        data.user.role === "STUDENT"
          ? "/student-portal"
          : data.user.role === "INSTRUCTOR"
            ? "/workouts"
            : "/dashboard";

      navigate(destination);
    } catch (err) {
      const error = err as {
        response?: { data?: { message?: string } };
      };

      setError(
        error?.response?.data?.message ||
          (err instanceof Error ? err.message : "Erro ao fazer login")
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 p-4">
      <video autoPlay muted loop playsInline preload="auto" className="absolute inset-0 h-full w-full object-cover">
        <source src="/videos/evocore-training.mp4" type="video/mp4" />
      </video>

      <div className="absolute inset-0 bg-slate-950/65" />
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/70 via-transparent to-slate-950/80" />
      <div className="pointer-events-none absolute -left-40 -top-40 h-[600px] w-[600px] rounded-full bg-sky-500/15 blur-[180px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-green-500/10 blur-[180px]" />

      <div className="relative z-10 w-full max-w-md rounded-3xl border border-slate-700/80 bg-slate-900/85 p-8 shadow-2xl shadow-black/50 backdrop-blur-xl login-card-animation">
        <div className="mb-8 flex justify-center"><Logo /></div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">{error}</div>}
          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            required
            autoComplete="email"
            className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-sky-400"
          />
          <input
            type="password"
            placeholder="Senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            required
            autoComplete="current-password"
            className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-sky-400"
          />

          <div className="-mt-1 text-right">
            <Link to="/forgot-password" className="text-sm font-medium text-sky-400 transition-colors hover:text-sky-300">
              Esqueci minha senha
            </Link>
          </div>
          <button type="submit" disabled={loading} className="w-full rounded-xl bg-sky-500 p-3 font-bold text-slate-950 shadow-lg shadow-sky-500/40 transition-all duration-300 hover:bg-sky-400 disabled:opacity-50">
            {loading ? "Entrando..." : "Entrar"}
          </button>
        </form>

        <div className="mt-6 space-y-5 text-center">
          <div>
            <p className="text-sm text-slate-400">É aluno e ainda não possui acesso?</p>
            <Link to="/student-registration" className="mt-2 inline-block font-semibold text-emerald-400 transition-colors hover:text-emerald-300">
              Criar conta de aluno
            </Link>
            <p className="mt-2 text-xs text-slate-500">
              Ainda está escolhendo? <Link to="/plans" className="font-medium text-sky-400 hover:text-sky-300">Conheça os planos</Link>
            </p>
          </div>

          <div className="border-t border-slate-700/80 pt-4">
            <p className="text-sm text-slate-400">É professor e ainda não possui acesso?</p>
            <Link to="/instructor-registration" className="mt-2 inline-block font-semibold text-sky-400 transition-colors hover:text-sky-300">
              Solicitar cadastro
            </Link>
          </div>

          <div className="border-t border-slate-700/80 pt-4">
            <p className="text-sm text-slate-400">É proprietário de uma academia?</p>
            <Link to="/register-gym" className="mt-2 inline-block font-semibold text-sky-400 transition-colors hover:text-sky-300">
              Cadastrar minha academia
            </Link>
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-slate-400">
          Criado por <span className="font-medium text-sky-400">Eduardo Silveira</span>
        </p>
      </div>

      <div className="absolute bottom-5 z-10 text-center">
        <p className="text-xs font-semibold tracking-[0.3em] text-white/60">EVOCORE • SUA EVOLUÇÃO NÃO TEM LIMITES</p>
      </div>
    </div>
  );
}
