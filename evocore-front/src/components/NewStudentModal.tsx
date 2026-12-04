import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "../services/api";
import type { StudentOption } from "../hooks/useStudents";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";

type Props = {
  onClose: () => void;
  onSuccess: (student: StudentOption) => void | Promise<void>;
};

export default function NewStudentModal({
  onClose,
  onSuccess,
}: Props) {

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [form, setForm] =
    useState({
      name: "",
      email: "",
      password: "",
      phone: "",
      address: "",
      birthDate: "",
    });

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [loading, onClose]);

  async function handleSubmit(
    e: FormEvent<HTMLFormElement>
  ) {

    e.preventDefault();
    setError("");

    try {

      setLoading(true);

      const response = await api.post(
        "/students",
        {
          ...form,
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
          address: form.address.trim() || undefined,
          birthDate: form.birthDate || undefined,
        }
      );

      await onSuccess(response.data.data);
      onClose();
      showSuccess("Aluno cadastrado com sucesso.");

    } catch (error) {
      const message = getErrorMessage(error, "Erro ao cadastrar aluno.");
      setError(message);
      showError(message);

    } finally {

      setLoading(false);
    }
  }

  return (

    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !loading) {
          onClose();
        }
      }}
      className="
        fixed
        inset-0
        bg-black/60
        flex
        items-center
        justify-center
        z-50
      "
    >

      <div
        className="
          bg-slate-900
          w-full
          max-w-xl
          rounded-3xl
          p-8
          border
          border-slate-800
        "
      >

        <h2
          className="
            text-2xl
            font-bold
            text-white
            mb-6
          "
        >
          Novo Aluno
        </h2>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >

          <input
            placeholder="Nome"
            required
            minLength={3}
            autoComplete="name"
            value={form.name}
            onChange={(e) =>
              setForm({
                ...form,
                name: e.target.value,
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            placeholder="Email"
            required
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={(e) =>
              setForm({
                ...form,
                email: e.target.value,
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            type="password"
            placeholder="Senha"
            required
            minLength={6}
            autoComplete="new-password"
            value={form.password}
            onChange={(e) =>
              setForm({
                ...form,
                password: e.target.value,
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            type="tel"
            placeholder="Telefone"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) =>
              setForm({
                ...form,
                phone: e.target.value,
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            placeholder="Endereço"
            autoComplete="street-address"
            value={form.address}
            onChange={(e) =>
              setForm({
                ...form,
                address: e.target.value,
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            type="date"
            aria-label="Data de nascimento"
            value={form.birthDate}
            onChange={(e) =>
              setForm({
                ...form,
                birthDate:
                  e.target.value,
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          {error && (
            <p
              role="alert"
              className="text-sm text-red-300"
            >
              {error}
            </p>
          )}

          <div className="flex gap-3">

            <button
              type="button"
              onClick={onClose}
              className="
                flex-1
                p-3
                rounded-xl
                bg-slate-700
                text-white
              "
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={loading}
              className="
                flex-1
                p-3
                rounded-xl
                bg-sky-500
                text-white
              "
            >
              {loading
                ? "Salvando..."
                : "Salvar"}
            </button>

          </div>

        </form>

      </div>

    </div>
  );
}