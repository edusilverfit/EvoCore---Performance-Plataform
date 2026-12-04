import { useEffect, useState } from "react";
import Sidebar from "../../components/sidebar";
import { useStudents } from "../../hooks/useStudents";
import { api } from "../../services/api";

type ProgressPhotos = {
  frontPhotoUrl?: string | null;
  leftSidePhotoUrl?: string | null;
  rightSidePhotoUrl?: string | null;
  backPhotoUrl?: string | null;
};

type Assessment = {
  id: string;
  weight?: number | null;
  bodyFatPercentage?: number | null;
  muscleMass?: number | null;
  bmi?: number | null;
  createdAt: string;
  photos?: ProgressPhotos | null;
};

function differenceLabel(
  first: number | null | undefined,
  last: number | null | undefined,
  suffix: string
) {
  if (first == null || last == null) return "—";
  const difference = Number(last) - Number(first);
  const prefix = difference > 0 ? "+" : "";
  return `${prefix}${difference.toFixed(2).replace("-0.00", "0.00")} ${suffix}`;
}

export default function EvolutionComparison() {
  const { students, loading: studentsLoading } = useStudents();
  const [studentId, setStudentId] = useState("");
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!studentId) {
      setAssessments([]);
      setError("");
      return;
    }

    let active = true;

    async function loadAssessments() {
      setLoading(true);
      setError("");

      try {
        const response = await api.get(`/assessments/student/${studentId}`);
        const records = response.data?.data;
        if (active) {
          setAssessments(Array.isArray(records) ? records : []);
        }
      } catch {
        if (active) {
          setAssessments([]);
          setError("Não foi possível carregar a evolução deste aluno.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadAssessments();
    return () => {
      active = false;
    };
  }, [studentId]);

  const chronological =
    [...assessments].sort(
      (left, right) =>
        new Date(left.createdAt).getTime() -
        new Date(right.createdAt).getTime()
    );
  const first = chronological[0];
  const last = chronological[chronological.length - 1];

  return (
    <div className="flex">
      <Sidebar />

      <main className="min-w-0 flex-1 min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-6 text-white md:p-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold md:text-4xl">Comparativo Físico</h1>
            <p className="mt-2 text-slate-400">Compare a primeira e a última avaliação.</p>
          </div>

          <label className="text-sm text-slate-300">
            Aluno
            <select
              value={studentId}
              onChange={(event) => setStudentId(event.target.value)}
              className="mt-2 block min-w-64 rounded-xl border border-slate-700 bg-slate-900 p-3 text-white"
            >
              <option value="">Selecione um aluno</option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.user?.name || "Aluno sem nome"}
                </option>
              ))}
            </select>
          </label>
        </div>

        {studentsLoading || loading ? (
          <p className="text-slate-400">Carregando...</p>
        ) : error ? (
          <p role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-300">
            {error}
          </p>
        ) : !studentId ? (
          <p className="rounded-xl border border-slate-800 p-5 text-slate-400">
            Selecione um aluno para visualizar o comparativo.
          </p>
        ) : chronological.length < 2 ? (
          <p className="rounded-xl border border-slate-800 p-5 text-slate-400">
            São necessárias pelo menos duas avaliações.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              {[
                { title: "Antes", assessment: first },
                { title: "Depois", assessment: last },
              ].map(({ title, assessment }) => (
                <article
                  key={title}
                  className="overflow-hidden rounded-3xl border border-slate-800 bg-slate-950"
                >
                  {assessment.photos?.frontPhotoUrl ? (
                    <img
                      src={assessment.photos.frontPhotoUrl}
                      alt={`Foto ${title.toLowerCase()} do aluno`}
                      className="h-[500px] w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-[500px] items-center justify-center bg-slate-900 text-slate-500">
                      Foto frontal não disponível
                    </div>
                  )}
                  <div className="p-6">
                    <h2 className="text-2xl font-bold">{title}</h2>
                    <p className="mt-1 text-sm text-slate-400">
                      {new Date(assessment.createdAt).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {[
                ["Peso", differenceLabel(first.weight, last.weight, "kg")],
                ["Gordura corporal", differenceLabel(first.bodyFatPercentage, last.bodyFatPercentage, "%")],
                ["Massa muscular", differenceLabel(first.muscleMass, last.muscleMass, "kg")],
                ["IMC", differenceLabel(first.bmi, last.bmi, "")],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
                  <span className="text-slate-400">{label}</span>
                  <h2 className="mt-2 text-3xl font-black text-green-400">{value}</h2>
                </div>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}