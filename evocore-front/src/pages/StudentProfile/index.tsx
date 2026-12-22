import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import EditStudentModal from "../../components/EditStudentModal";
import StudentAttendanceHistory from "../../components/StudentAttendanceHistory";
import Sidebar from "../../components/sidebar";
import {
  workoutCategoryLabels,
  type WorkoutCategory,
} from "../../constants/workout-categories";
import type { StudentOption } from "../../hooks/useStudents";
import { api } from "../../services/api";

type Metric = number | string | null | undefined;

type Assessment = {
  id: string;
  createdAt: string;
  weight?: Metric;
  height?: Metric;
  bmi?: Metric;
  bodyFatPercentage?: Metric;
  muscleMass?: Metric;
  observations?: string | null;
  instructor?: { user?: { name?: string } };
  measurements?: Record<string, Metric> | null;
  photos?: {
    frontPhotoUrl?: string | null;
    leftSidePhotoUrl?: string | null;
    rightSidePhotoUrl?: string | null;
    backPhotoUrl?: string | null;
    notes?: string | null;
  } | null;
};

type Workout = {
  id: string;
  name: string;
  category: WorkoutCategory;
  notes?: string | null;
  createdAt: string;
  instructor?: { user?: { name?: string } };
  exercises: Array<{
    id: string;
    exerciseName: string;
    sets: number;
    repetitions: number;
    restSeconds: number;
  }>;
};

type Payment = {
  id: string;
  amount: Metric;
  dueDate: string;
  paidAt?: string | null;
  status: string;
  enrollment?: { plan?: { name: string } | null } | null;
};

type Enrollment = {
  id: string;
  startDate: string;
  endDate: string;
  status: string;
  plan: { name: string; price: Metric; durationMonths: number };
};

type StudentProfileData = StudentOption & {
  birthDate?: string | null;
  createdAt: string;
  user?: {
    name: string;
    email: string;
    active?: boolean;
  };
  assessments: Assessment[];
  workouts: Workout[];
  payments: Payment[];
  enrollments: Enrollment[];
};

const profileSections = [
  ["dados", "Dados"],
  ["avaliacoes", "Avaliações"],
  ["fotos", "Fotos"],
  ["pagamentos", "Pagamentos"],
  ["frequencia", "Frequência"],
  ["treinos", "Treinos"],
  ["graficos", "Gráficos"],
];

function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
}

function formatMetric(value: Metric, unit = "") {
  if (value === null || value === undefined || value === "") return "—";
  const number = Number(value);
  return Number.isFinite(number)
    ? `${number.toLocaleString("pt-BR")} ${unit}`.trim()
    : "—";
}

function formatMoney(value: Metric) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(amount)
    : "—";
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    PENDING: "Pendente",
    PAID: "Pago",
    OVERDUE: "Atrasado",
    CANCELLED: "Cancelado",
    ACTIVE: "Ativa",
    EXPIRED: "Expirada",
  };
  return labels[status] || status;
}

function MetricChart({
  title,
  data,
  dataKey,
  color,
  unit,
}: {
  title: string;
  data: Array<Record<string, string | number | null>>;
  dataKey: string;
  color: string;
  unit: string;
}) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
      <h3 className="mb-4 font-semibold text-white">{title}</h3>
      {data.length === 0 ? (
        <p className="py-12 text-center text-sm text-slate-500">
          Sem dados suficientes para exibir o gráfico.
        </p>
      ) : (
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
              <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
              <XAxis dataKey="date" stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#020617",
                  borderColor: "#334155",
                  borderRadius: 12,
                  color: "#fff",
                }}
                formatter={(value) => [`${formatMetric(value as Metric, unit)}`, title]}
              />
              <Line
                type="monotone"
                dataKey={dataKey}
                stroke={color}
                strokeWidth={3}
                dot={{ r: 4 }}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </article>
  );
}

function StudentProfileSkeleton() {
  return (
    <section
      role="status"
      aria-label="Carregando perfil do aluno"
      aria-busy="true"
      className="mt-6 animate-pulse space-y-6"
    >
      <span className="sr-only">Carregando perfil do aluno...</span>

      <div className="flex items-center gap-4 rounded-3xl border border-slate-800 bg-slate-950 p-6">
        <div className="h-16 w-16 shrink-0 rounded-full bg-slate-800" />
        <div className="flex-1 space-y-3">
          <div className="h-6 w-48 max-w-full rounded-lg bg-slate-800" />
          <div className="h-4 w-64 max-w-full rounded-lg bg-slate-800" />
          <div className="h-5 w-20 rounded-full bg-slate-800" />
        </div>
        <div className="hidden h-10 w-28 rounded-xl bg-slate-800 sm:block" />
      </div>

      <div className="flex gap-3 overflow-hidden border-b border-slate-800 pb-3">
        {profileSections.map(([sectionId]) => (
          <div
            key={sectionId}
            className="h-10 w-28 shrink-0 rounded-lg bg-slate-800"
          />
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="h-28 rounded-2xl border border-slate-800 bg-slate-900"
          />
        ))}
      </div>

      <div className="h-40 rounded-2xl border border-slate-800 bg-slate-900" />
    </section>
  );
}

export default function StudentProfile() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<StudentProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [qrCode, setQrCode] = useState("");
  const [generatingQr, setGeneratingQr] = useState(false);
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      if (!id) {
        setError("Identificador do aluno inválido.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");

      try {
        const response = await api.get(`/students/${id}`);
        const student = response.data?.data as StudentProfileData | undefined;
        if (!student) throw new Error("Perfil do aluno não encontrado.");
        if (active) setProfile(student);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar o perfil do aluno."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => {
      active = false;
    };
  }, [id]);

  const chronologicalAssessments = useMemo(
    () =>
      [...(profile?.assessments || [])].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      ),
    [profile?.assessments]
  );

  const chartData = useMemo(
    () =>
      chronologicalAssessments.map((assessment) => ({
        date: new Date(assessment.createdAt).toLocaleDateString("pt-BR", {
          month: "short",
          year: "2-digit",
        }),
        weight: assessment.weight == null ? null : Number(assessment.weight),
        bodyFat:
          assessment.bodyFatPercentage == null
            ? null
            : Number(assessment.bodyFatPercentage),
        muscleMass:
          assessment.muscleMass == null ? null : Number(assessment.muscleMass),
      })),
    [chronologicalAssessments]
  );

  const gallery = useMemo(
    () =>
      (profile?.assessments || []).flatMap((assessment) => {
        const photos: Array<[string, string | null | undefined]> = [
          ["Frente", assessment.photos?.frontPhotoUrl],
          ["Lado esquerdo", assessment.photos?.leftSidePhotoUrl],
          ["Lado direito", assessment.photos?.rightSidePhotoUrl],
          ["Costas", assessment.photos?.backPhotoUrl],
        ];
        return photos.flatMap(([view, url]) =>
          url
            ? [{ id: `${assessment.id}-${view}`, view, url, date: assessment.createdAt }]
            : []
        );
      }),
    [profile?.assessments]
  );

  async function reloadProfile() {
    if (!id) return;
    const response = await api.get(`/students/${id}`);
    setProfile(response.data.data as StudentProfileData);
  }

  async function handleGenerateQrCode() {
    if (!id) return;

    const confirmed = window.confirm(
      "Gerar um novo QR Code? O código anterior deixará de funcionar."
    );

    if (!confirmed) return;

    try {
      setGeneratingQr(true);
      setQrError("");

      const response = await api.post(
        `/students/${id}/regenerate-qr`
      );

      const generatedQrCode = response.data?.data?.qrCode;

      if (!generatedQrCode) {
        throw new Error("Não foi possível obter o QR Code.");
      }

      setQrCode(generatedQrCode);
    } catch (error) {
      console.error(error);

      setQrError(
        error instanceof Error
          ? error.message
          : "Erro ao gerar QR Code."
      );
    } finally {
      setGeneratingQr(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="min-w-0 flex-1 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 p-6 text-white md:p-8">
        <Link to="/students" className="text-sm font-medium text-sky-300 hover:text-sky-200">
          ← Voltar para alunos
        </Link>

        {loading ? (
          <StudentProfileSkeleton />
        ) : error || !profile ? (
          <p role="alert" className="mt-8 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-300">
            {error || "Perfil do aluno indisponível."}
          </p>
        ) : (
          <>
            <header className="my-6 flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-950 p-6">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-sky-500/20 text-2xl font-bold text-sky-300">
                  {(profile.user?.name || "A").charAt(0).toUpperCase()}
                </div>
                <div>
                  <h1 className="text-2xl font-bold md:text-3xl">
                    {profile.user?.name || "Aluno"}
                  </h1>
                  <p className="text-slate-400">{profile.user?.email || "—"}</p>
                  <span className={`mt-2 inline-flex rounded-full px-3 py-1 text-xs font-bold ${profile.active ? "bg-green-500/15 text-green-300" : "bg-slate-700 text-slate-300"}`}>
                    {profile.active ? "ATIVO" : "INATIVO"}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-900"
              >
                Editar dados
              </button>
            </header>

            <nav
              className="sticky top-0 z-10 mb-6 flex gap-2 overflow-x-auto border-b border-slate-800 bg-slate-950/95 py-2 backdrop-blur"
              aria-label="Navegação do perfil do aluno"
            >
              {profileSections.map(([sectionId, label]) => (
                <a
                  key={sectionId}
                  href={`#${sectionId}`}
                  className="whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold text-slate-300 transition hover:bg-slate-800 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  {label}
                </a>
              ))}
            </nav>

            <section id="dados" className="scroll-mt-20 space-y-4">
              <h2 className="text-2xl font-bold">Dados do aluno</h2>
              <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {[
                  ["Nome completo", profile.user?.name || "—"],
                  ["E-mail", profile.user?.email || "—"],
                  ["Telefone", profile.phone || "—"],
                  ["Data de nascimento", formatDate(profile.birthDate)],
                  ["Endereço", profile.address || "—"],
                  ["Cadastro", formatDate(profile.createdAt)],
                ].map(([label, value]) => (
                  <article key={label} className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
                    <p className="text-sm text-slate-400">{label}</p>
                    <p className="mt-2 break-words font-semibold">{value}</p>
                  </article>
                ))}
                <article className="rounded-2xl border border-slate-800 bg-slate-950 p-5 md:col-span-2 xl:col-span-3">
                  <h2 className="mb-4 text-lg font-semibold">Matrículas</h2>
                  {profile.enrollments.length === 0 ? (
                    <p className="text-slate-400">Nenhuma matrícula cadastrada.</p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {profile.enrollments.map((enrollment) => (
                        <div key={enrollment.id} className="rounded-xl bg-slate-900 p-4">
                          <div className="flex justify-between gap-3">
                            <span className="font-semibold">{enrollment.plan.name}</span>
                            <span className="text-sm text-sky-300">{statusLabel(enrollment.status)}</span>
                          </div>
                          <p className="mt-2 text-sm text-slate-400">
                            {formatDate(enrollment.startDate)} – {formatDate(enrollment.endDate)}
                            {" · "}{formatMoney(enrollment.plan.price)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              </section>
            </section>

            <article className="rounded-2xl border border-slate-800 bg-slate-950 p-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-semibold">
                    QR Code de acesso
                  </h2>

                  <p className="mt-1 text-sm text-slate-400">
                    Código individual para check-in do aluno.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateQrCode}
                  disabled={generatingQr}
                  className="rounded-xl bg-sky-500 px-5 py-3 text-sm font-semibold text-white hover:bg-sky-600 disabled:opacity-50"
                >
                  {generatingQr
                    ? "Gerando..."
                    : qrCode
                      ? "Gerar novo QR Code"
                      : "Gerar QR Code"}
                </button>
              </div>

              {qrError && (
                <p className="mt-4 text-sm text-red-400" role="alert">
                  {qrError}
                </p>
              )}

              {qrCode && (
                <div className="mt-6 flex flex-col items-center rounded-2xl bg-slate-900 p-6">
                  <div className="rounded-xl bg-white p-3">
                    <img
                      src={qrCode}
                      alt="QR Code de acesso do aluno"
                      className="h-64 w-64"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      const link = document.createElement("a");
                      link.href = qrCode;
                      link.download = "qrcode-aluno.png";
                      link.click();
                    }}
                    className="mt-4 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-white hover:bg-emerald-600"
                  >
                    Baixar QR Code
                  </button>
                </div>
              )}
            </article>

            <section id="avaliacoes" className="mt-10 scroll-mt-20 space-y-4">
              <h2 className="text-2xl font-bold">Avaliações</h2>
              <section className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                {profile.assessments.length === 0 ? (
                  <p className="p-5 text-slate-400">Nenhuma avaliação cadastrada.</p>
                ) : (
                  <table className="w-full min-w-[760px] text-left">
                    <thead className="bg-slate-900 text-sm text-slate-300">
                      <tr>
                        {["Data", "Peso", "Altura", "IMC", "Gordura", "Massa muscular", "Instrutor"].map((heading) => (
                          <th key={heading} className="p-4">{heading}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {profile.assessments.map((assessment) => (
                        <tr key={assessment.id} className="border-t border-slate-800">
                          <td className="p-4">{formatDate(assessment.createdAt)}</td>
                          <td className="p-4">{formatMetric(assessment.weight, "kg")}</td>
                          <td className="p-4">{formatMetric(assessment.height, "m")}</td>
                          <td className="p-4">{formatMetric(assessment.bmi)}</td>
                          <td className="p-4">{formatMetric(assessment.bodyFatPercentage, "%")}</td>
                          <td className="p-4">{formatMetric(assessment.muscleMass, "kg")}</td>
                          <td className="p-4">{assessment.instructor?.user?.name || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            </section>

            <section id="fotos" className="mt-10 scroll-mt-20 space-y-4">
              <h2 className="text-2xl font-bold">Fotos</h2>
              {gallery.length === 0 ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-400">
                  Nenhuma foto de evolução cadastrada.
                </p>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {gallery.map((photo) => (
                    <figure key={photo.id} className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-950">
                      <img src={photo.url} alt={`Foto ${photo.view} do aluno`} className="h-80 w-full object-cover" loading="lazy" />
                      <figcaption className="flex justify-between p-4 text-sm">
                        <span className="font-semibold">{photo.view}</span>
                        <time className="text-slate-400">{formatDate(photo.date)}</time>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>

            <section id="pagamentos" className="mt-10 scroll-mt-20 space-y-4">
              <h2 className="text-2xl font-bold">Pagamentos</h2>
              {profile.payments.length === 0 ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-400">
                  Nenhum pagamento cadastrado.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-950">
                  <table className="w-full min-w-[620px] text-left">
                    <thead className="bg-slate-900 text-sm text-slate-300">
                      <tr>
                        {["Vencimento", "Plano", "Valor", "Status", "Pago em"].map((heading) => (
                          <th key={heading} className="p-4">{heading}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {profile.payments.map((payment) => (
                        <tr key={payment.id} className="border-t border-slate-800">
                          <td className="p-4">{formatDate(payment.dueDate)}</td>
                          <td className="p-4">{payment.enrollment?.plan?.name || "—"}</td>
                          <td className="p-4">{formatMoney(payment.amount)}</td>
                          <td className="p-4">{statusLabel(payment.status)}</td>
                          <td className="p-4">{formatDate(payment.paidAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {id && <StudentAttendanceHistory key={id} studentId={id} />}

            <section id="treinos" className="mt-10 scroll-mt-20 space-y-4">
              <h2 className="text-2xl font-bold">Treinos</h2>
              {profile.workouts.length === 0 ? (
                <p className="rounded-2xl border border-slate-800 bg-slate-950 p-5 text-slate-400">
                  Nenhum treino cadastrado.
                </p>
              ) : (
                <div className="grid gap-4 xl:grid-cols-2">
                  {profile.workouts.map((workout) => (
                    <article key={workout.id} className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
                      <div className="flex flex-wrap justify-between gap-2">
                        <h2 className="text-lg font-semibold">{workout.name}</h2>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-3 py-1 text-xs font-semibold text-sky-300">
                            {workoutCategoryLabels[workout.category]}
                          </span>
                          <span className="text-sm text-slate-400">{formatDate(workout.createdAt)}</span>
                        </div>
                      </div>
                      <p className="mt-1 text-sm text-slate-400">Instrutor: {workout.instructor?.user?.name || "—"}</p>
                      {workout.notes && <p className="mt-3 text-sm text-slate-300">{workout.notes}</p>}
                      {workout.exercises.length > 0 && (
                        <ul className="mt-4 divide-y divide-slate-800">
                          {workout.exercises.map((exercise) => (
                            <li key={exercise.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm">
                              <span>{exercise.exerciseName}</span>
                              <span className="text-slate-400">
                                {exercise.sets} séries × {exercise.repetitions} repetições
                                {" · "}{exercise.restSeconds}s de descanso
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  ))}
                </div>
              )}
            </section>

            <section id="graficos" className="mt-10 scroll-mt-20 space-y-4">
              <h2 className="text-2xl font-bold">Gráficos de evolução</h2>
              <section className="grid gap-4 xl:grid-cols-3">
                <MetricChart title="Evolução do peso" data={chartData} dataKey="weight" color="#38bdf8" unit="kg" />
                <MetricChart title="Gordura corporal" data={chartData} dataKey="bodyFat" color="#a78bfa" unit="%" />
                <MetricChart title="Massa muscular" data={chartData} dataKey="muscleMass" color="#4ade80" unit="kg" />
              </section>
            </section>
          </>
        )}

        {editing && profile && (
          <EditStudentModal
            student={profile}
            onClose={() => setEditing(false)}
            onSuccess={async () => {
              await reloadProfile();
              setEditing(false);
            }}
          />
        )}
      </main>

      <button
        type="button"
        onClick={handleGenerateQrCode}
        disabled={generatingQr}
      >
        {generatingQr ? "Gerando..." : "Gerar QR Code"}
      </button>
    </div>
  );
}
