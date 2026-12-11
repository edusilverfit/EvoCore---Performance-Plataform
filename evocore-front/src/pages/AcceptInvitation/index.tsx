import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Logo from "../../components/Logo";
import { api } from "../../services/api";

export default function AcceptInvitation() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    if (!token) {
      setError("Link de convite inválido ou inexistente.");
      return;
    }

    if (password.length < 8) {
      setError("A senha deve ter pelo menos 8 caracteres.");
      return;
    }

    if (password.length > 72) {
      setError("A senha deve ter no máximo 72 caracteres.");
      return;
    }

    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);

    try {
      await api.post("/api/instructor-invitations/accept", {
        token,
        password,
      });

      navigate("/login", {
        replace: true,
        state: {
          success: "Conta ativada com sucesso! Faça login para continuar.",
        },
      });
    } catch (err) {
      const error = err as {
        response?: {
          data?: {
            message?: string;
          };
        };
      };

      setError(
        error.response?.data?.message ||
          "Não foi possível ativar sua conta."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center relative overflow-hidden p-4">

      <div className="absolute pointer-events-none top-[-150px] left-[-100px] w-[600px] h-[600px] rounded-full bg-sky-500/10 blur-[180px]" />

      <div className="absolute pointer-events-none bottom-[-150px] right-[-100px] w-[500px] h-[500px] rounded-full bg-green-500/10 blur-[180px]" />

      <div className="w-full max-w-md bg-slate-900/80 backdrop-blur-lg border border-slate-800 p-8 rounded-3xl shadow-2xl relative z-10">

        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        <h1 className="text-2xl font-bold text-white text-center mb-2">
          Ativar sua conta
        </h1>

        <p className="text-slate-400 text-sm text-center mb-8">
          Defina sua senha para começar a utilizar o EvoCore.
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          {!token && (
            <div className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300">
              Link de convite inválido ou inexistente.
            </div>
          )}

          <input
            type="password"
            placeholder="Nova senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
          />

          <input
            type="password"
            placeholder="Confirme sua senha"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
            required
            minLength={8}
            maxLength={72}
            autoComplete="new-password"
            className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
          />

          <button
            type="submit"
            disabled={loading || !token}
            className="w-full p-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold transition-all duration-300 shadow-lg shadow-sky-500/40"
          >
            {loading ? "Ativando conta..." : "Ativar minha conta"}
          </button>

        </form>

        <p className="mt-6 text-center text-sm text-slate-400">
          Criado por{" "}
          <span className="font-medium text-sky-400">
            Eduardo Silveira
          </span>
        </p>

      </div>
    </div>
  );
}