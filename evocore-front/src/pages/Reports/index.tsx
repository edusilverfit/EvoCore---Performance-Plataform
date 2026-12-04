import { useEffect, useState } from "react";
import ManagementLayout from "../../components/ManagementLayout";
import { useStudents } from "../../hooks/useStudents";
import { api } from "../../services/api";

export default function Reports() {
  const { students, loading: studentsLoading, error: studentsError } =
    useStudents();
  const [studentId, setStudentId] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!studentId && !studentsLoading) {
      const firstActiveStudent = students.find((student) => student.active);
      if (firstActiveStudent) {
        setStudentId(firstActiveStudent.id);
      }
    }
  }, [studentId, students, studentsLoading]);

  async function handleDownload() {
    if (!studentId) {
      setError("Selecione um aluno para gerar o relatório.");
      return;
    }

    setError("");
    setMessage("");
    setDownloading(true);

    try {
      const response = await api.get(
        `/reports/student/${encodeURIComponent(studentId)}`,
        { responseType: "blob" }
      );
      const pdf = new Blob([response.data], {
        type: "application/pdf",
      });

      if (pdf.size === 0) {
        throw new Error("O servidor retornou um relatório vazio.");
      }

      const objectUrl = URL.createObjectURL(pdf);
      const link = document.createElement("a");
      const student = students.find((item) => item.id === studentId);
      const fileName = (student?.user?.name || "aluno")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9-]+/g, "-")
        .replace(/^-|-$/g, "")
        .toLowerCase();

      link.href = objectUrl;
      link.download = `relatorio-${fileName || "aluno"}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setMessage("Relatório gerado e baixado com sucesso.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Não foi possível gerar o relatório."
      );
    } finally {
      setDownloading(false);
    }
  }

  const activeStudents = students.filter((student) => student.active);

  return (
    <ManagementLayout
      title="Relatórios"
      description="Gere o relatório de evolução física de um aluno em PDF."
    >
      {studentsError && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-300"
        >
          {studentsError}
        </p>
      )}

      <section className="max-w-2xl rounded-2xl border border-slate-800 bg-slate-950 p-6">
        <label className="block text-sm text-slate-300">
          Aluno
          <select
            value={studentId}
            onChange={(event) => {
              setStudentId(event.target.value);
              setMessage("");
              setError("");
            }}
            disabled={studentsLoading}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          >
            <option value="">Selecione um aluno</option>
            {activeStudents.map((student) => (
              <option key={student.id} value={student.id}>
                {student.user?.name || student.user?.email || student.id}
              </option>
            ))}
          </select>
        </label>

        <p className="mt-4 text-sm text-slate-400">
          O PDF reúne avaliações, medidas corporais e frequência do aluno.
        </p>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {error}
          </p>
        )}
        {message && (
          <p role="status" className="mt-4 text-sm text-green-300">
            {message}
          </p>
        )}

        <button
          type="button"
          onClick={handleDownload}
          disabled={downloading || studentsLoading || !studentId}
          className="mt-6 rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {downloading ? "Gerando relatório..." : "Baixar relatório PDF"}
        </button>
      </section>

      {!studentsLoading && activeStudents.length === 0 && !studentsError && (
        <p className="mt-6 text-slate-400">
          Cadastre um aluno ativo para gerar relatórios.
        </p>
      )}
    </ManagementLayout>
  );
}
