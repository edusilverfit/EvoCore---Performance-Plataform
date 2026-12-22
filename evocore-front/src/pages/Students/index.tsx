import { useState } from "react";
import { Link } from "react-router-dom";

import Sidebar from "../../components/sidebar";
import NewStudentModal from "../../components/NewStudentModal";
import EditStudentModal from "../../components/EditStudentModal";
import EnrollmentModal from "../../components/EnrollmentModal";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";

import { useStudents }
  from "../../hooks/useStudents";
import type { StudentOption } from "../../hooks/useStudents";

export default function Students() {

  const [openModal, setOpenModal] = useState(false);

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [sort, setSort] = useState<"default" | "asc" | "desc">("default");

  const [selectedStudent, setSelectedStudent] = useState<StudentOption | null>(null);
  const [enrollmentStudent, setEnrollmentStudent] = useState<StudentOption | null>(null);

  const {
    students,
    setStudents,
    loading,
    error,
    reload,
  } = useStudents();

  const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const query = normalize(search.trim());
  const filteredStudents = students.filter((student: StudentOption) =>
    (status === "all" || student.active === (status === "active")) &&
    (!query || normalize(student.user?.name ?? "").includes(query) ||
      normalize(student.user?.email ?? "").includes(query))
  );
  if (sort !== "default") {
    filteredStudents.sort((a, b) => (sort === "asc" ? 1 : -1) *
      (a.user?.name ?? "").localeCompare(b.user?.name ?? "", "pt-BR"));
  }

  async function handleDelete(
    id: string
  ) {

    const confirmed =
      confirm(
        "Deseja realmente excluir este aluno?"
      );

    if (!confirmed) return;

    try {
      await api.delete(`/students/${id}`);
      setStudents((previous) =>
        previous.filter((student) => student.id !== id)
      );
      showSuccess("Aluno excluído com sucesso.");

    } catch (error) {
      showError(getErrorMessage(error, "Não foi possível excluir o aluno."));
    }
  }

  function handleEdit(student: StudentOption) {
    setSelectedStudent(student);
  }

  return (

    <div className="flex">

      <Sidebar />

      <main
        className="
          flex-1
          min-h-screen
          bg-gradient-to-br
          from-slate-950
          via-slate-900
          to-slate-950
          p-8
        "
      >

        {/* Cabeçalho */}

        <div
          className="
            flex
            justify-between
            items-center
            mb-8
          "
        >

          <div>

            <h1
              className="
                text-4xl
                font-bold
                text-white
              "
            >
              Alunos
            </h1>

            <p
              className="
                text-slate-400
              "
            >
              Gerenciamento de alunos
            </p>

          </div>

          <button
            onClick={() =>
              setOpenModal(true)
            }
            className="
              px-5
              py-3
              rounded-xl
              bg-sky-500
              hover:bg-sky-400
              text-white
              font-semibold
            "
          >
            + Novo Aluno
          </button>

        </div>

        {/* Busca */}

        <div className="mb-6 flex flex-wrap items-end gap-4">

          <input
            type="text"
            aria-label="Buscar aluno"
            placeholder="Buscar aluno..."
            value={search}
            onChange={(e) =>
              setSearch(
                e.target.value
              )
            }
            className="
              w-full
              max-w-md
              p-3
              rounded-xl
              bg-slate-900
              border
              border-slate-800
              text-white
            "
          />

          <label className="text-sm text-slate-400">Filtrar por status
            <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="mt-1 block rounded-xl border border-slate-800 bg-slate-900 p-3 text-white">
              <option value="all">Todos</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </select>
          </label>
          <label className="text-sm text-slate-400">Ordenar
            <select value={sort} onChange={(event) => setSort(event.target.value as typeof sort)} className="mt-1 block rounded-xl border border-slate-800 bg-slate-900 p-3 text-white">
              <option value="default">Ordem original</option>
              <option value="asc">Nome de A a Z</option>
              <option value="desc">Nome de Z a A</option>
            </select>
          </label>

        </div>

        {/* Loading */}

        {error ? (
          <div role="alert" className="mb-4 text-red-300">
            <p>{error}</p>
            <button type="button" onClick={() => void reload()} className="mt-2 underline">Tentar novamente</button>
          </div>
        ) : loading ? (

          <p className="text-white">
            Carregando...
          </p>

        ) : (

          <div
            className="
              bg-slate-950
              border
              border-slate-800
              rounded-3xl
              overflow-hidden
            "
          >

            <p role="status" className="px-4 py-3 text-sm text-slate-400">{filteredStudents.length} de {students.length} alunos</p>
            {filteredStudents.length === 0 && <p className="px-4 py-6 text-slate-400">
              {students.length ? "Nenhum aluno corresponde aos filtros." : "Nenhum aluno cadastrado."}
            </p>}
            <div className="overflow-x-auto">

            <table
              className="
                w-full
                text-white
              "
            >

              <thead>

                <tr
                  className="
                    bg-slate-900
                  "
                >

                  <th className="p-4 text-left">
                    Nome
                  </th>

                  <th className="p-4 text-left">
                    Email
                  </th>

                  <th className="p-4 text-left">
                    Telefone
                  </th>

                  <th className="p-4 text-left">
                    Status
                  </th>

                  <th className="p-4 text-left">
                    Ações
                  </th>

                </tr>

              </thead>

              <tbody>

                {filteredStudents.map(
                  (student: StudentOption) => (

                    <tr
                      key={student.id}
                      className="
                        border-t
                        border-slate-800
                        hover:bg-slate-900/50
                      "
                    >

                      <td className="p-4">
                        {
                          student.user?.name
                        }
                      </td>

                      <td className="p-4">
                        {
                          student.user?.email
                        }
                      </td>

                      <td className="p-4">
                        {student.phone}
                      </td>

                      <td className="p-4">

                        <span
                          className={`
                            px-3
                            py-1
                            rounded-full
                            text-xs
                            font-bold

                            ${
                              student.active
                                ? "bg-green-500/20 text-green-400"
                                : "bg-red-500/20 text-red-400"
                            }
                          `}
                        >
                          {
                            student.active
                              ? "ATIVO"
                              : "INATIVO"
                          }
                        </span>

                      </td>

                      <td className="p-4">

                        <div className="flex gap-2">
                          <Link
                            to={`/students/${student.id}`}
                            className="rounded-lg bg-sky-600 px-3 py-2 text-white hover:bg-sky-500"
                          >
                            Perfil
                          </Link>

                          <button
                            type="button"
                            onClick={() => setEnrollmentStudent(student)}
                            disabled={!student.active}
                            className="rounded-lg bg-emerald-600 px-3 py-2 text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            Matricular
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleEdit(student)
                            }
                            className="
                              px-3
                              py-2
                              rounded-lg
                              bg-amber-500
                              hover:bg-amber-400
                              text-white
                            "
                          >
                            Editar
                          </button>

                          <button
                            onClick={() =>
                              handleDelete(
                                student.id
                              )
                            }
                            className="
                              px-3
                              py-2
                              rounded-lg
                              bg-red-500
                              hover:bg-red-400
                              text-white
                            "
                          >
                            Excluir
                          </button>

                        </div>

                      </td>

                    </tr>

                  )
                )}

              </tbody>

            </table>
            </div>

          </div>

        )}

        {openModal && (
         <NewStudentModal
            onClose={() => setOpenModal(false)}
            onSuccess={async (newStudent) => {
            setStudents((previous) => [...previous, newStudent]);
            await reload();
            setOpenModal(false);
          }}
          />
        )}

        {enrollmentStudent && (
          <EnrollmentModal
            student={enrollmentStudent}
            onClose={() => setEnrollmentStudent(null)}
            onSuccess={async () => {
              setEnrollmentStudent(null);
              await reload();
            }}
          />
        )}

        {selectedStudent && (
          <EditStudentModal
            student={selectedStudent}
            onClose={() => setSelectedStudent(null)}
            onSuccess={async () => {
              await reload();
              setSelectedStudent(null);
            }}
          />
        )}

      </main>

    </div>
  );
}
