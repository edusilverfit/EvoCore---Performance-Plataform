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

  const [selectedStudent, setSelectedStudent] = useState<StudentOption | null>(null);
  const [enrollmentStudent, setEnrollmentStudent] = useState<StudentOption | null>(null);

  const {
    students,
    setStudents,
    loading,
    reload,
  } = useStudents();

  const filteredStudents =
    students.filter(
      (student: StudentOption) =>

        student.user?.name
          ?.toLowerCase()
          .includes(
            search.toLowerCase()
          ) ||

        student.user?.email
          ?.toLowerCase()
          .includes(
            search.toLowerCase()
          )
    );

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

        <div className="mb-6">

          <input
            type="text"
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

        </div>

        {/* Loading */}

        {loading ? (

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