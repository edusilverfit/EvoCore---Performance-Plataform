import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Logo from "../../components/Logo";
import { api } from "../../services/api";

type RegisteredUser = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT";
};

type RegistrationResponse = {
  user: RegisteredUser;
  token: string;
  qrCode: string;
  enrollmentId?: string | null;
  initialPaymentId?: string | null;
};

export default function StudentRegistration() {
  const navigate = useNavigate();
  const { slug = "" } = useParams();
  const [gymName, setGymName] = useState("");
  const [gymLoading, setGymLoading] = useState(true);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [registered, setRegistered] = useState<RegistrationResponse | null>(null);

  useEffect(() => {
    let active = true;
    api.get<{ data: { name: string } }>(`/api/gyms/public/${encodeURIComponent(slug)}`)
      .then(({ data }) => { if (active) setGymName(data.data.name); })
      .catch(() => { if (active) setError("Não foi possível validar o link desta academia."); })
      .finally(() => { if (active) setGymLoading(false); });
    return () => { active = false; };
  }, [slug]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    if (password !== confirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);

    try {
      if (!slug || !gymName) {
        setError("Acesse o cadastro pelo endereço público de uma academia.");
        return;
      }

      const response = await api.post("/auth/register-student", {
        name,
        email,
        password,
        gymSlug: slug,
        planId: new URLSearchParams(window.location.search).get("planId") || undefined,
      });

      const data = response.data?.data as RegistrationResponse | undefined;

      if (!data?.token || !data.user || !data.qrCode) {
        throw new Error("Não foi possível concluir o cadastro. Tente novamente.");
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));

      if (data.initialPaymentId) {
        const checkoutResponse = await api.post(
          `/api/payments/${encodeURIComponent(data.initialPaymentId)}/checkout`
        );
        const checkoutUrl = checkoutResponse.data?.data?.checkoutUrl;
        if (typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://")) {
          throw new Error("Não foi possível iniciar o pagamento. Acesse seu portal para tentar novamente.");
        }
        window.location.assign(checkoutUrl);
        return;
      }

      setRegistered(data);
    } catch (err) {
      const requestError = err as {
        response?: {
          data?: {
            message?: string;
          };
        };
      };

      setError(
        requestError.response?.data?.message ||
          (err instanceof Error
            ? err.message
            : "Não foi possível criar sua conta.")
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
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        {registered ? (
          <div className="space-y-5 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-3xl text-emerald-400">
              ✓
            </div>

            <h1 className="text-2xl font-bold text-white">
              Conta criada com sucesso!
            </h1>

            <p className="text-sm leading-relaxed text-slate-400">
              Bem-vindo(a), {registered.user.name}. Sua conta de aluno já está ativa.
              Guarde seu QR Code para utilizar nos recursos de acesso do EvoCore.
            </p>

            <div className="mx-auto w-fit rounded-2xl border border-slate-700 bg-white p-3">
              <img
                src={registered.qrCode}
                alt="Seu QR Code de acesso"
                className="h-48 w-48"
              />
            </div>

            <p className="break-all text-xs text-slate-500">
              {registered.user.email}
            </p>

            <button
              type="button"
              onClick={() => navigate("/student-portal", { replace: true })}
              className="w-full rounded-xl bg-sky-500 p-3 font-bold text-slate-950 shadow-lg shadow-sky-500/30 transition-colors hover:bg-sky-400"
            >
              Acessar meu portal
            </button>
          </div>
        ) : (
          <>
            <h1 className="mb-2 text-center text-2xl font-bold text-white">
              Cadastro de aluno
            </h1>

            <p className="mb-3 text-center text-sm font-semibold text-sky-400">
              {gymLoading ? "Validando academia..." : gymName || "Academia não identificada"}
            </p>
            <p className="mb-8 text-center text-sm text-slate-400">
              Crie sua conta para se matricular e acompanhar sua evolução.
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

              <label className="block space-y-2">
                <span className="text-sm font-medium text-slate-300">Nome completo</span>
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={loading}
                  required
                  minLength={3}
                  maxLength={120}
                  autoComplete="name"
                  placeholder="Seu nome completo"
                  className="w-full rounded-lg border border-slate-700 bg-slate-800 p-3 text-white outline-none focus:border-sky-400"
                />
              </label>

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

              <label className="block space-y-2">
                <span className="text-sm font-medium text-slate-300">Senha</span>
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
                className="w-full rounded-xl bg-emerald-500 p-3 font-bold text-slate-950 shadow-lg shadow-emerald-500/30 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading ? "Criando sua conta..." : "Criar conta de aluno"}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-400">
              Já possui uma conta?{" "}
              <Link
                to="/login"
                className="font-semibold text-sky-400 transition-colors hover:text-sky-300"
              >
                Entrar
              </Link>
            </p>
          </>
        )}

        <p className="mt-6 text-center text-xs text-slate-500">
          EvoCore • Sua evolução não tem limites
        </p>
      </section>
    </main>
  );
}
