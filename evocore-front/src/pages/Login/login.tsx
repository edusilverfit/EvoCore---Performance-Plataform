import Logo from "../../components/Logo";
import { useState, type FormEvent } from "react";
import { useNavigate, Link } from "react-router-dom";
import { api } from "../../services/api";

export default function Login() {
  const navigate = useNavigate();

  const [email, setEmail] =
    useState("");

  const [password, setPassword] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  async function handleSubmit(
    e: FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();
    setError("");
    setLoading(true);
    console.log("LOGIN SUBMIT");



    try {
      const response = await api.post("/auth/login", {
        email,
        password,
      });
      const data = response.data;

      if (!data.token) {
        throw new Error("Resposta inválida do servidor");
      }

      localStorage.setItem("token", data.token);

      localStorage.setItem(
        "user",
        JSON.stringify(data.user)
      );

      navigate("/dashboard");
    } catch (err) {
      const error = err as {
        response?: {
          data?: {
            message?: string;
          };
        };
      };

      setError(
        error?.response?.data?.message ||
        (err instanceof Error
          ? err.message
          : "Erro ao fazer login")
      );
    }
    finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center relative overflow-hidden p-4">

      <div
        className="
    w-full
    max-w-md
    bg-slate-900/80
    backdrop-blur-lg
    border
    border-slate-800
    p-8
    rounded-3xl
    shadow-2xl
    z-10
  "
      >

        <div className="mb-8 flex justify-center">
          <Logo />
        </div>

        <div
          className="
    absolute
    pointer-events-none
    top-[-150px]
    left-[-100px]
    w-[600px]
    h-[600px]
    rounded-full
    bg-sky-500/10
    blur-[180px]
  "
        />

        <div
          className="
    absolute
    bottom-[-150px]
    right-[-100px]
    w-[500px]
    h-[500px]
    rounded-full
    bg-green-500/10
    blur-[180px]
  "
        />

        <form
          onSubmit={handleSubmit}
          className="relative z-10 space-y-4"
        >

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-sm text-red-300"
            >
              {error}
            </div>
          )}

          <input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) =>
              setEmail(e.target.value)
            }
            disabled={loading}
            required
            className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
          />

          <input
            type="password"
            placeholder="Senha"
            value={password}
            onChange={(e) =>
              setPassword(e.target.value)
            }
            disabled={loading}
            required
            className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
          />

          <button
            type="submit"
            disabled={loading}
            className="w-full p-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold transition-all duration-300 shadow-lg shadow-sky-500/40"
          >
            {loading
              ? "Entrando..."
              : "Entrar"}
          </button>

        </form>

        <div className="relative z-20 mt-6 text-center">
          <p className="text-sm text-slate-400">
            É professor e ainda não possui acesso?
          </p>

          <Link
            to="/instructor-registration"
            className="relative z-20 inline-block mt-2 font-semibold text-sky-400 hover:text-sky-300 transition-colors cursor-pointer"
          >
            Solicitar cadastro
          </Link>
        </div>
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