import { useEffect, useState } from "react";
import { api } from "../services/api";
import type { StudentOption } from "../hooks/useStudents";
import {
  getErrorMessage,
  showError,
  showSuccess,
} from "../utils/toast";

type Props = {
  onClose: () => void;
  onSuccess: (student: StudentOption) => void | Promise<void>;
};

interface CreateStudentResponse {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  student: StudentOption;
  qrCode?: string;
}

export default function NewStudentModal({
  onClose,
  onSuccess,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [studentName, setStudentName] = useState("");

  const [form, setForm] = useState({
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

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [loading, onClose]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    try {
      setLoading(true);
      setError("");

      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        birthDate: form.birthDate || undefined,
      };

      const response = await api.post("/students", payload);

      const created = response.data.data;

      let newStudent: StudentOption;
      let returnedQrCode = "";
      let returnedName = "";

      if (created.student && created.user) {
        const data = created as CreateStudentResponse;

        newStudent = {
          ...data.student,
          user: {
            name: data.user.name,
            email: data.user.email,
          },
        };

        returnedQrCode = data.qrCode ?? "";
        returnedName = data.user.name;
      } else {
        newStudent = created as StudentOption;

        returnedName =
          newStudent.user?.name ?? payload.name;
      }

      await onSuccess(newStudent);

      showSuccess("Aluno cadastrado com sucesso.");

      if (returnedQrCode) {
        setStudentName(returnedName);
        setQrCode(returnedQrCode);
      } else {
        onClose();
      }
    } catch (error) {
      console.error(error);

      const message = getErrorMessage(
        error,
        "Erro ao cadastrar aluno."
      );

      setError(message);
      showError(message);
    } finally {
      setLoading(false);
    }
  }

  function handleDownloadQrCode() {
    const link = document.createElement("a");

    link.href = qrCode;
    link.download = `qrcode-${studentName
      .replace(/\s+/g, "-")
      .toLowerCase()}.png`;

    link.click();
  }

  return (
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (
          event.target === event.currentTarget &&
          !loading
        ) {
          onClose();
        }
      }}
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
    >
      <div
        className="bg-slate-900 w-full max-w-xl rounded-3xl p-8 border border-slate-800 max-h-[90vh] overflow-y-auto"
      >
        {qrCode ? (
          <div className="text-center">
            <h2 className="text-2xl font-bold text-white mb-3">
              Aluno cadastrado!
            </h2>

            <p className="text-slate-400 mb-6">
              O QR Code de acesso de{" "}
              <span className="text-white font-semibold">
                {studentName}
              </span>{" "}
              foi gerado com sucesso.
            </p>

            <div className="bg-white rounded-2xl p-4 inline-block mb-6">
              <img
                src={qrCode}
                alt={`QR Code de acesso de ${studentName}`}
                className="w-64 h-64"
              />
            </div>

            <p className="text-sm text-slate-400 mb-6">
              Este código será utilizado pelo aluno para
              realizar o check-in na academia.
              Salve e compartilhe a imagem com o aluno.
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleDownloadQrCode}
                className="flex-1 p-3 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-semibold transition"
              >
                Baixar QR Code
              </button>

              <button
                type="button"
                onClick={onClose}
                className="flex-1 p-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-white transition"
              >
                Concluir
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-white mb-6">
              Novo Aluno
            </h2>

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              <input
                required
                placeholder="Nome"
                value={form.name}
                onChange={(e) =>
                  setForm({ ...form, name: e.target.value })
                }
                className="w-full p-3 rounded bg-slate-800 text-white"
              />

              <input
                required
                type="email"
                placeholder="Email"
                value={form.email}
                onChange={(e) =>
                  setForm({ ...form, email: e.target.value })
                }
                className="w-full p-3 rounded bg-slate-800 text-white"
              />

              <input
                required
                type="password"
                placeholder="Senha"
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
                className="w-full p-3 rounded bg-slate-800 text-white"
              />

              <input
                placeholder="Telefone"
                value={form.phone}
                onChange={(e) =>
                  setForm({ ...form, phone: e.target.value })
                }
                className="w-full p-3 rounded bg-slate-800 text-white"
              />

              <input
                placeholder="Endereço"
                value={form.address}
                onChange={(e) =>
                  setForm({ ...form, address: e.target.value })
                }
                className="w-full p-3 rounded bg-slate-800 text-white"
              />

              <label
                htmlFor="birthDate"
                className="sr-only"
              >
                Data de nascimento
              </label>

              <input
                id="birthDate"
                type="date"
                value={form.birthDate}
                onChange={(e) =>
                  setForm({ ...form, birthDate: e.target.value })
                }
                className="w-full p-3 rounded bg-slate-800 text-white"
              />

              {error && (
                <p
                  role="alert"
                  className="text-red-400 text-sm"
                >
                  {error}
                </p>
              )}

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={loading}
                  className="flex-1 p-3 rounded-xl bg-slate-700 text-white disabled:opacity-50"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 p-3 rounded-xl bg-sky-500 text-white disabled:opacity-50"
                >
                  {loading ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}