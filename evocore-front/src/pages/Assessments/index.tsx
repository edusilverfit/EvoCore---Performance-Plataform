import { useEffect, useState, type FormEvent } from "react";
import ManagementLayout from "../../components/ManagementLayout";
import { useInstructors } from "../../hooks/useInstructors";
import { useStudents } from "../../hooks/useStudents";
import { api } from "../../services/api";
import { getErrorMessage, showError, showSuccess } from "../../utils/toast";

type AssessmentRecord = {
  id: string;
  createdAt: string;
  weight?: number | string | null;
  height?: number | string | null;
  bmi?: number | string | null;
  bodyFatPercentage?: number | string | null;
  muscleMass?: number | string | null;
  observations?: string | null;
  photos?: ProgressPhotoRecord | null;
};

type ProgressPhotoRecord = {
  id: string;
  frontPhotoUrl?: string | null;
  leftSidePhotoUrl?: string | null;
  rightSidePhotoUrl?: string | null;
  backPhotoUrl?: string | null;
  notes?: string | null;
};

const photoSides = [
  { field: "frontPhoto", label: "Frente" },
  { field: "leftSidePhoto", label: "Lado esquerdo" },
  { field: "rightSidePhoto", label: "Lado direito" },
  { field: "backPhoto", label: "Costas" },
] as const;

type PhotoField = (typeof photoSides)[number]["field"];

function emptyPhotoFiles(): Record<PhotoField, File | null> {
  return {
    frontPhoto: null,
    leftSidePhoto: null,
    rightSidePhoto: null,
    backPhoto: null,
  };
}

function formatMetric(value: number | string | null | undefined, unit: string) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const number = Number(value);
  return Number.isFinite(number) ? `${number.toLocaleString("pt-BR")} ${unit}` : "—";
}

export default function Assessments() {
  const { students, loading: studentsLoading, error: studentsError } =
    useStudents();
  const { instructors, loading: instructorsLoading, error: instructorsError } =
    useInstructors();
  const [studentId, setStudentId] = useState("");
  const [instructorId, setInstructorId] = useState("");
  const [assessments, setAssessments] = useState<AssessmentRecord[]>([]);
  const [loadingAssessments, setLoadingAssessments] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [weight, setWeight] = useState("");
  const [height, setHeight] = useState("");
  const [bodyFat, setBodyFat] = useState("");
  const [muscleMass, setMuscleMass] = useState("");
  const [observations, setObservations] = useState("");
  const [photoNotes, setPhotoNotes] = useState("");
  const [photoFiles, setPhotoFiles] = useState<Record<PhotoField, File | null>>(
    emptyPhotoFiles
  );
  const [photoInputVersion, setPhotoInputVersion] = useState(0);
  const [pendingPhotoAssessmentId, setPendingPhotoAssessmentId] = useState<string | null>(null);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  function clearPhotoSelection() {
    setPhotoFiles(emptyPhotoFiles());
    setPhotoNotes("");
    setPhotoInputVersion((version) => version + 1);
  }

  function handlePhotoChange(field: PhotoField, file: File | undefined) {
    if (!file) return true;

    const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!acceptedTypes.includes(file.type)) {
      showError("Envie uma imagem JPG, PNG ou WebP.");
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      showError("Cada imagem deve ter no máximo 5 MB.");
      return false;
    }

    setPhotoFiles((current) => ({ ...current, [field]: file }));
    return true;
  }

  async function uploadProgressPhotos(assessmentId: string) {
    const formData = new FormData();
    formData.append("assessmentId", assessmentId);
    if (photoNotes.trim()) formData.append("notes", photoNotes.trim());
    for (const { field } of photoSides) {
      const file = photoFiles[field];
      if (file) formData.append(field, file);
    }

    setUploadingPhotos(true);
    try {
      const response = await api.post<{ data: ProgressPhotoRecord }>(
        "/progress-photos/upload",
        formData
      );
      const photos = response.data?.data;
      if (!photos?.id) {
        throw new Error("Resposta inválida ao salvar as fotos.");
      }

      setAssessments((current) =>
        current.map((assessment) =>
          assessment.id === assessmentId ? { ...assessment, photos } : assessment
        )
      );
      setPendingPhotoAssessmentId(null);
      setError("");
      clearPhotoSelection();
      return true;
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível enviar as fotos.");
      setError(`A avaliação foi salva, mas as fotos não foram enviadas: ${message}`);
      showError(message);
      return false;
    } finally {
      setUploadingPhotos(false);
    }
  }

  useEffect(() => {
    if (!studentId && !studentsLoading) {
      const firstActiveStudent = students.find((student) => student.active);
      if (firstActiveStudent) {
        setStudentId(firstActiveStudent.id);
      }
    }
  }, [studentId, students, studentsLoading]);

  useEffect(() => {
    if (!studentId) {
      setAssessments([]);
      setLoadingAssessments(false);
      return;
    }

    let active = true;
    setLoadingAssessments(true);
    setError("");

    async function loadAssessments() {
      try {
        const response = await api.get(
          `/assessments/student/${studentId}`
        );
        const records = response.data?.data;

        if (!Array.isArray(records)) {
          throw new Error("Resposta inválida ao carregar avaliações.");
        }

        if (active) {
          setAssessments(records);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Não foi possível carregar as avaliações."
          );
        }
      } finally {
        if (active) {
          setLoadingAssessments(false);
        }
      }
    }

    loadAssessments();

    return () => {
      active = false;
    };
  }, [studentId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaving(true);

    const optionalNumber = (value: string) =>
      value.trim() ? Number(value) : undefined;

    try {
      const response = await api.post<{ data: AssessmentRecord }>(
        "/assessments",
        {
          studentId,
          instructorId,
          weight: optionalNumber(weight),
          height: optionalNumber(height),
          bodyFatPercentage: optionalNumber(bodyFat),
          muscleMass: optionalNumber(muscleMass),
          observations: observations.trim() || undefined,
        }
      );

      const createdAssessment = response.data.data;
      setAssessments((current) => [createdAssessment, ...current]);
      setWeight("");
      setHeight("");
      setBodyFat("");
      setMuscleMass("");
      setObservations("");

      const hasPhotos = photoSides.some(({ field }) => photoFiles[field] !== null);
      if (hasPhotos) {
        const photosUploaded = await uploadProgressPhotos(createdAssessment.id);
        if (!photosUploaded) {
          setPendingPhotoAssessmentId(createdAssessment.id);
          return;
        }
        showSuccess("Avaliação registrada e fotos enviadas ao Cloudinary.");
      } else {
        clearPhotoSelection();
        showSuccess("Avaliação registrada com sucesso.");
      }
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível registrar a avaliação.");
      setError(message);
      showError(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(assessmentId: string) {
    if (!window.confirm("Excluir esta avaliação?")) {
      return;
    }

    setError("");

    try {
      await api.delete(`/assessments/${assessmentId}`);
      setAssessments((current) =>
        current.filter((assessment) => assessment.id !== assessmentId)
      );
      showSuccess("Avaliação excluída com sucesso.");
    } catch (err) {
      const message = getErrorMessage(err, "Não foi possível excluir a avaliação.");
      setError(message);
      showError(message);
    }
  }

  const activeStudents = students.filter((student) => student.active);
  const pageError = error || studentsError || instructorsError;

  return (
    <ManagementLayout
      title="Avaliações"
      description="Registre e consulte as avaliações físicas dos alunos."
    >
      <div className="mb-6 max-w-xl">
        <label className="text-sm text-slate-300">
          Aluno
          <select
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            disabled={
              studentsLoading ||
              saving ||
              pendingPhotoAssessmentId !== null
            }
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-950 p-3 text-white"
          >
            <option value="">Selecione um aluno</option>
            {activeStudents.map((student) => (
              <option key={student.id} value={student.id}>
                {student.user?.name || student.user?.email || student.id}
              </option>
            ))}
          </select>
        </label>
      </div>

      {pageError && (
        <p
          role="alert"
          className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-red-300"
        >
          {pageError}
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        className="mb-8 grid gap-4 rounded-2xl border border-slate-800 bg-slate-950 p-5 md:grid-cols-2"
      >
        <h2 className="text-xl font-semibold md:col-span-2">
          Nova avaliação
        </h2>
        <label className="text-sm text-slate-300">
          Instrutor
          <select
            required
            value={instructorId}
            onChange={(event) => setInstructorId(event.target.value)}
            disabled={instructorsLoading}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          >
            <option value="">Selecione um instrutor</option>
            {instructors.map((instructor) => (
              <option key={instructor.id} value={instructor.id}>
                {instructor.user?.name || instructor.id}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-slate-300">
          Peso (kg)
          <input
            type="number"
            min="0.1"
            step="0.01"
            value={weight}
            onChange={(event) => setWeight(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <label className="text-sm text-slate-300">
          Altura (m)
          <input
            type="number"
            min="0.1"
            step="0.01"
            value={height}
            onChange={(event) => setHeight(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <label className="text-sm text-slate-300">
          Gordura corporal (%)
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            value={bodyFat}
            onChange={(event) => setBodyFat(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <label className="text-sm text-slate-300">
          Massa muscular (kg)
          <input
            type="number"
            min="0"
            step="0.01"
            value={muscleMass}
            onChange={(event) => setMuscleMass(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <label className="text-sm text-slate-300 md:col-span-2">
          Observações
          <textarea
            rows={3}
            value={observations}
            onChange={(event) => setObservations(event.target.value)}
            className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white"
          />
        </label>
        <fieldset className="rounded-xl border border-slate-800 p-4 md:col-span-2">
          <legend className="px-2 font-semibold text-white">
            Fotos de evolução no Cloudinary
          </legend>
          <p className="mb-4 text-sm text-slate-400">
            JPG, PNG ou WebP, até 5 MB por imagem. As fotos serão vinculadas a esta avaliação.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {photoSides.map(({ field, label }) => (
              <label key={field} className="text-sm text-slate-300">
                {label}
                <input
                  key={`${field}-${photoInputVersion}`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={saving || pendingPhotoAssessmentId !== null}
                  onChange={(event) => {
                    if (!handlePhotoChange(field, event.target.files?.[0])) {
                      event.currentTarget.value = "";
                    }
                  }}
                  className="mt-2 block w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-sm text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-sky-500 file:px-3 file:py-2 file:font-semibold file:text-slate-950"
                />
                {photoFiles[field] && (
                  <span className="mt-1 block truncate text-xs text-slate-400">
                    {photoFiles[field].name} ·{" "}
                    {(photoFiles[field].size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                )}
              </label>
            ))}
          </div>
          <label className="mt-4 block text-sm text-slate-300">
            Observações das fotos
            <textarea
              rows={2}
              value={photoNotes}
              onChange={(event) => setPhotoNotes(event.target.value)}
              disabled={saving || pendingPhotoAssessmentId !== null}
              className="mt-2 w-full rounded-lg border border-slate-700 bg-slate-900 p-3 text-white disabled:opacity-50"
            />
          </label>
        </fieldset>
        <button
          type="submit"
          disabled={
            saving ||
            pendingPhotoAssessmentId !== null ||
            studentsLoading ||
            instructorsLoading ||
            !studentId ||
            instructors.length === 0
          }
          className="rounded-xl bg-sky-500 px-5 py-3 font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-50 md:col-span-2 md:justify-self-start"
        >
          {saving ? "Salvando..." : "Registrar avaliação"}
        </button>
      </form>

      {pendingPhotoAssessmentId && (
        <div
          role="alert"
          className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
        >
          <p className="text-sm text-amber-200">
            A avaliação foi salva, mas o envio das fotos falhou. Tente novamente ou descarte as fotos selecionadas.
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => void uploadProgressPhotos(pendingPhotoAssessmentId)}
              disabled={uploadingPhotos}
              className="rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50"
            >
              {uploadingPhotos ? "Enviando..." : "Tentar novamente"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingPhotoAssessmentId(null);
                clearPhotoSelection();
                setError("");
              }}
              disabled={uploadingPhotos}
              className="rounded-lg border border-slate-600 px-4 py-2 text-sm text-slate-200 disabled:opacity-50"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      <section aria-labelledby="assessment-history-heading">
        <h2 id="assessment-history-heading" className="mb-4 text-xl font-semibold">
          Histórico de avaliações
        </h2>
        {loadingAssessments ? (
          <p className="text-slate-400">Carregando avaliações...</p>
        ) : assessments.length === 0 ? (
          <p className="rounded-xl border border-slate-800 p-5 text-slate-400">
            Selecione um aluno para consultar ou registre uma avaliação.
          </p>
        ) : (
          <div className="space-y-4">
            {assessments.map((assessment) => (
              <article
                key={assessment.id}
                className="rounded-2xl border border-slate-800 bg-slate-950 p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h3 className="font-semibold">
                    {new Date(assessment.createdAt).toLocaleDateString("pt-BR")}
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleDelete(assessment.id)}
                    disabled={pendingPhotoAssessmentId === assessment.id}
                    className="text-sm text-red-400 hover:text-red-300"
                  >
                    Excluir
                  </button>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
                  <div>
                    <dt className="text-slate-400">Peso</dt>
                    <dd className="mt-1">{formatMetric(assessment.weight, "kg")}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Altura</dt>
                    <dd className="mt-1">{formatMetric(assessment.height, "m")}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">IMC</dt>
                    <dd className="mt-1">{formatMetric(assessment.bmi, "")}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Gordura corporal</dt>
                    <dd className="mt-1">
                      {formatMetric(assessment.bodyFatPercentage, "%")}
                    </dd>
                  </div>
                </dl>
                {assessment.observations && (
                  <p className="mt-4 whitespace-pre-wrap text-sm text-slate-300">
                    {assessment.observations}
                  </p>
                )}
                {assessment.photos && (
                  <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {[
                      { label: "Frente", url: assessment.photos.frontPhotoUrl },
                      { label: "Lado esquerdo", url: assessment.photos.leftSidePhotoUrl },
                      { label: "Lado direito", url: assessment.photos.rightSidePhotoUrl },
                      { label: "Costas", url: assessment.photos.backPhotoUrl },
                    ]
                      .filter(
                        (photo): photo is { label: string; url: string } =>
                          Boolean(photo.url)
                      )
                      .map((photo) => (
                        <figure key={photo.label}>
                          <img
                            src={photo.url}
                            alt={`Foto de evolução: ${photo.label.toLowerCase()}`}
                            loading="lazy"
                            className="aspect-square w-full rounded-lg object-cover"
                          />
                          <figcaption className="mt-1 text-xs text-slate-400">
                            {photo.label}
                          </figcaption>
                        </figure>
                      ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </ManagementLayout>
  );
}
