import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Logo from "../../components/Logo";
import { api } from "../../services/api";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../../utils/toast";

export default function InstructorRegistration() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const gymSlug = new URLSearchParams(window.location.search).get("gymSlug")?.trim() ?? "";

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!gymSlug) {
      showError("Este link não está associado a uma academia. Solicite o link oficial à academia.");
      return;
    }

    setLoading(true);

    try {
      await api.post("/api/instructor-registration-requests", {
        name,
        email,
        specialty,
        gymSlug,
      });

      showSuccess("Solicitação enviada com sucesso!");

      setSubmitted(true);
      setName("");
      setEmail("");
      setSpecialty("");
    } catch (error) {
      showError(
        getErrorMessage(
          error,
          "Não foi possível enviar sua solicitação."
        )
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

        {submitted ? (
          <div className="text-center space-y-5">

            <div className="mx-auto w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center">
              <span className="text-3xl text-green-400">✓</span>
            </div>

            <h1 className="text-2xl font-bold text-white">
              Solicitação enviada!
            </h1>

            <p className="text-slate-400 text-sm leading-relaxed">
              Sua solicitação de cadastro foi recebida e está
              aguardando a aprovação do administrador.
              Você receberá um convite por e-mail caso seja aprovado.
            </p>

            <Link
              to="/login"
              className="block w-full p-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold transition-all"
            >
              Voltar ao login
            </Link>

          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold text-white text-center mb-2">
              Cadastro de professor
            </h1>

            <p className="text-slate-400 text-sm text-center mb-8">
              Preencha seus dados para solicitar acesso ao EvoCore.
            </p>

            {!gymSlug && <p role="alert" className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-200">Acesse pelo link de cadastro fornecido pela academia.</p>}
            <form onSubmit={handleSubmit} className="space-y-4">

              <input
                type="text"
                placeholder="Nome completo"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={loading}
                required
                minLength={3}
                maxLength={120}
                className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
              />

              <input
                type="email"
                placeholder="E-mail"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={loading}
                required
                maxLength={254}
                className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
              />

              <input
                type="text"
                placeholder="Especialidade"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                disabled={loading}
                required
                minLength={2}
                maxLength={100}
                className="w-full p-3 rounded-lg bg-slate-800 text-white border border-slate-700 outline-none focus:border-sky-400"
              />

              <button
                type="submit"
                disabled={loading || !gymSlug}
                className="w-full p-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-950 font-bold transition-all duration-300 shadow-lg shadow-sky-500/40"
              >
                {loading ? "Enviando..." : "Solicitar cadastro"}
              </button>

            </form>

            <p className="mt-6 text-center text-sm text-slate-400">
              Já possui uma conta?{" "}
              <Link
                to="/login"
                className="font-medium text-sky-400 hover:text-sky-300"
              >
                Entrar
              </Link>
            </p>
          </>
        )}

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