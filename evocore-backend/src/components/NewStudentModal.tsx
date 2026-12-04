import { useState } from "react";
import { api } from "../services/api";

type Props = {
  onClose: () => void;
  onSuccess: (
    student: any
  ) => void;
};

export default function NewStudentModal({
  onClose,
  onSuccess,
}: Props) {

  const [loading, setLoading] =
    useState(false);

  const [form, setForm] =
    useState({
      name: "",
      email: "",
      password: "",
      phone: "",
      address: "",
      birthDate: "",
    });

    

  async function handleSubmit(
    e: React.FormEvent
  ) {

    e.preventDefault();

    try {

      setLoading(true);

      const response =
  await api.post(
    "/students",
    form
  );

onSuccess(
  response.data.data
);

      onClose();

    } catch (error) {

      console.error(error);

      alert(
        "Erro ao cadastrar aluno"
      );

    } finally {

      setLoading(false);
    }
  }

  return (

    <div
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
            value={form.name}
            onChange={(e) =>
              setForm({
                ...form,
                name: e.target.value
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            placeholder="Email"
            value={form.email}
            onChange={(e) =>
              setForm({
                ...form,
                email: e.target.value
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            type="password"
            placeholder="Senha"
            value={form.password}
            onChange={(e) =>
              setForm({
                ...form,
                password: e.target.value
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            placeholder="Telefone"
            value={form.phone}
            onChange={(e) =>
              setForm({
                ...form,
                phone: e.target.value
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            placeholder="Endereço"
            value={form.address}
            onChange={(e) =>
              setForm({
                ...form,
                address: e.target.value
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

          <input
            type="date"
            value={form.birthDate}
            onChange={(e) =>
              setForm({
                ...form,
                birthDate:
                  e.target.value
              })
            }
            className="w-full p-3 rounded bg-slate-800 text-white"
          />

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