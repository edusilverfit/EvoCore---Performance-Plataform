import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Logo from "../../components/Logo";
import { api } from "../../services/api";

const GENERIC_MESSAGE =
  "Se o endereço estiver cadastrado, você receberá instruções para redefinir sua senha.";

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);

    try {
      const response = await api.post("/auth/forgot-password", { email });
      setNotice(response.data?.message || GENERIC_MESSAGE);
    } catch (requestError) {
      const err = requestError as {
        response?: { data?: { message?: string } };
      };
      setError(
        err.response?.data?.message ||
          "Não foi possível processar sua solicitação. Tente novamente."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 p-4">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[600px] w-[600px] rounded-full bg-sky-500/10 blur-[180px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-[500px] w-[500px] rounded-full bg-emerald-500/10 blur-[180px]" />

      <section className="relative z-10 w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl backdrop-blur-xl">
        <div className="mb-8 flex justify-center"><Logo /></div>

        <h1 className="mb-2 text-center text-2xl font-bold text-white">
          Recuperar senha
        </h1>
        <p className="mb-8 text-center text-sm leading-relaxed text-slate-400">
          Informe o e-mail da sua conta. Enviaremos um link seguro para criar
          uma nova senha.
        </p>

        {notice ? (
          <div className="space-y-6">
            <div role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-sm leading-relaxed text-emerald-300">
              {notice}
            </div>
            <p className="text-center text-sm text-slate-400">
              Não recebeu o e-mail? Confira sua caixa de spam ou tente novamente.
            </p>
            <button
              type="button"
              onClick={() => setNotice("")}
              className="w-full rounded-xl border border-slate-700 p-3 font-semibold text-slate-200 transition-colors hover:bg-slate-800"
            >
              Tentar novamente
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}
            <label className="block space-y-2">
              <span className="text-sm font-medium text-slate-300">E-mail</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                disabled={loading}
                required
                maxLength={254}
                autoComplete="email"
                placeholder="voce@exemplo.com"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-sky-400"
              />
            </label>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-sky-500 p-3 font-bold text-slate-950 shadow-lg shadow-sky-500/30 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {loading ? "Enviando..." : "Enviar instruções"}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-slate-400">
          Lembrou sua senha?{" "}
          <Link to="/login" className="font-semibold text-sky-400 transition-colors hover:text-sky-300">
            Voltar ao login
          </Link>
        </p>
        <p className="mt-6 text-center text-xs text-slate-500">
          EvoCore • Sua evolução não tem limites
        </p>
      </section>
    </main>
  );
}
