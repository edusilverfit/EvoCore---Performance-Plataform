import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import Logo from "../../components/Logo";
import { api } from "../../services/api";

const TOKEN_PATTERN = /^[a-f0-9]{64}$/i;

export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const hasValidToken = TOKEN_PATTERN.test(token);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (!hasValidToken) {
      setError("O link de redefinição é inválido ou expirou.");
      return;
    }
    if (password.length < 8) {
      setError("A senha deve conter pelo menos 8 caracteres.");
      return;
    }
    if (new TextEncoder().encode(password).length > 72) {
      setError("A senha deve conter no máximo 72 bytes.");
      return;
    }
    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    try {
      await api.post("/auth/reset-password", {
        token,
        newPassword: password,
      });
      setCompleted(true);
      setPassword("");
      setConfirmPassword("");
      window.history.replaceState({}, "", window.location.pathname);
    } catch (requestError) {
      const err = requestError as {
        response?: { data?: { message?: string } };
      };
      setError(
        err.response?.data?.message ||
          "Não foi possível redefinir sua senha. Solicite um novo link."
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

        {completed ? (
          <div className="space-y-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-3xl text-emerald-400">
              ✓
            </div>
            <h1 className="text-2xl font-bold text-white">Senha redefinida</h1>
            <p role="status" className="text-sm leading-relaxed text-slate-400">
              Sua senha foi atualizada e todas as sessões anteriores foram encerradas.
              Entre novamente com sua nova senha.
            </p>
            <Link to="/login" className="block w-full rounded-xl bg-sky-500 p-3 font-bold text-slate-950 shadow-lg shadow-sky-500/30 transition-colors hover:bg-sky-400">
              Ir para o login
            </Link>
          </div>
        ) : (
          <>
            <h1 className="mb-2 text-center text-2xl font-bold text-white">
              Criar nova senha
            </h1>
            <p className="mb-8 text-center text-sm leading-relaxed text-slate-400">
              Escolha uma senha com pelo menos 8 caracteres. O link pode ser usado
              uma única vez.
            </p>

            {!hasValidToken ? (
              <div className="space-y-5">
                <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-3 text-sm text-red-300">
                  O link de redefinição é inválido ou expirou.
                </div>
                <Link to="/forgot-password" className="block text-center text-sm font-semibold text-sky-400 hover:text-sky-300">
                  Solicitar um novo link
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div role="alert" className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                    {error}
                  </div>
                )}
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-slate-300">Nova senha</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    disabled={loading}
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    placeholder="Mínimo de 8 caracteres"
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-sky-400"
                  />
                </label>
                <label className="block space-y-2">
                  <span className="text-sm font-medium text-slate-300">Confirmar senha</span>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    disabled={loading}
                    required
                    minLength={8}
                    maxLength={72}
                    autoComplete="new-password"
                    placeholder="Digite a senha novamente"
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-sky-400"
                  />
                </label>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-sky-500 p-3 font-bold text-slate-950 shadow-lg shadow-sky-500/30 transition-colors hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {loading ? "Salvando..." : "Redefinir senha"}
                </button>
              </form>
            )}
          </>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          EvoCore • Sua evolução não tem limites
        </p>
      </section>
    </main>
  );
}
