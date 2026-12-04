import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { StudentOption } from "../hooks/useStudents";
import { api } from "../services/api";
import { getErrorMessage, showError, showSuccess } from "../utils/toast";

type Props = {
  student: StudentOption;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
};

export default function EditStudentModal({
  student,
  onClose,
  onSuccess,
}: Props) {
  const [phone, setPhone] = useState(student.phone || "");
  const [address, setAddress] = useState(student.address || "");
  const [active, setActive] = useState(student.active);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setPhone(student.phone || "");
    setAddress(student.address || "");
    setActive(student.active);
  }, [student]);

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !loading) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [loading, onClose]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      await api.put(`/students/${student.id}`, {
        phone: phone.trim(),
        address: address.trim(),
        active,
      });
      await onSuccess();
      onClose();
      showSuccess("Dados do aluno atualizados.");
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível atualizar o aluno.");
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
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4"
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-student-dialog-title"
        className="my-auto w-full max-w-2xl rounded-2xl border border-slate-700 bg-slate-950 p-6 shadow-2xl"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 id="edit-student-dialog-title" className="text-2xl font-bold">
            Editar aluno
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Fechar"
            className="text-slate-400 hover:text-white disabled:opacity-50"
          >
            X
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-slate-300">
            Nome
            <input
              disabled
              value={student.user?.name || ""}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-slate-400"
            />
          </label>
          <label className="text-sm text-slate-300">
            E-mail
            <input
              disabled
              value={student.user?.email || ""}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-slate-400"
            />
          </label>
          <label className="text-sm text-slate-300">
            Telefone
            <input
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            />
          </label>
          <label className="text-sm text-slate-300">
            Endereço
            <input
              autoComplete="street-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
            />
          </label>
          <label className="flex items-center gap-3 text-sm text-slate-300 sm:col-span-2">
            <input
              type="checkbox"
              checked={active}
              onChange={(event) => setActive(event.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
            Aluno ativo
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-300 sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3 sm:col-span-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-xl border border-slate-700 px-5 py-3 text-slate-300 hover:bg-slate-900"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50"
            >
              {loading ? "Salvando..." : "Salvar alterações"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
