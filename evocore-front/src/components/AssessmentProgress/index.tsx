import { useState } from "react";

type Assessment = {
  id: string;
  createdAt: string;
  weight: number | string | null;
  bodyFatPercentage: number | string | null;
  muscleMass: number | string | null;
};

const metrics = {
  weight: { label: "Peso", unit: "kg" },
  bodyFatPercentage: { label: "Gordura corporal", unit: "%" },
  muscleMass: { label: "Massa muscular", unit: "kg" },
} as const;

type Metric = keyof typeof metrics;

export default function AssessmentProgress({ assessments }: { assessments: Assessment[] }) {
  const [metric, setMetric] = useState<Metric>("weight");
  const { label, unit } = metrics[metric];
  const points = assessments.flatMap((assessment) => {
    const raw = assessment[metric];
    const date = new Date(assessment.createdAt);
    if (raw == null || raw === "" || !Number.isFinite(Number(raw)) || !Number.isFinite(date.getTime())) return [];
    return [{ id: assessment.id, date, value: Number(raw) }];
  }).sort((a, b) => a.date.getTime() - b.date.getTime());
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const firstTime = points[0]?.date.getTime() ?? 0;
  const duration = (points[points.length - 1]?.date.getTime() ?? firstTime) - firstTime;
  const coordinates = points.map((point, index) => ({
    x: 12 + (duration ? (point.date.getTime() - firstTime) / duration : index / Math.max(points.length - 1, 1)) * 276,
    y: max === min ? 60 : 108 - (point.value - min) * 96 / (max - min),
  }));
  const format = (value: number) => value.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

  return (
    <section className="mb-6 rounded-2xl border border-slate-800 bg-slate-950 p-5">
      <h2 className="text-lg font-semibold text-white">Evolução física</h2>
      <p className="mt-1 text-sm text-slate-400">Compare os registros das avaliações recentes.</p>
      <label className="mt-4 block text-sm text-slate-400">Indicador
        <select value={metric} onChange={(event) => setMetric(event.target.value as Metric)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 p-2 text-white">
          {Object.entries(metrics).map(([key, item]) => <option key={key} value={key}>{item.label}</option>)}
        </select>
      </label>
      {points.length < 2 ? <p className="mt-4 text-sm text-slate-400">São necessários pelo menos dois registros de {label.toLowerCase()} para mostrar a evolução.</p> : (
        <>
          <svg viewBox="0 0 300 120" role="img" aria-label={`Evolução de ${label.toLowerCase()}`} className="mt-4 h-36 w-full">
            <polyline points={coordinates.map(({ x, y }) => `${x},${y}`).join(" ")} fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinejoin="round" />
            {coordinates.map(({ x, y }, index) => <circle key={points[index].id} cx={x} cy={y} r="4" fill="#38bdf8" />)}
          </svg>
          <p className="text-sm text-slate-300">Variação entre o primeiro e o último registro apresentado · {format(values[values.length - 1] - values[0])} {unit === "%" ? "p.p." : unit}</p>
          <ul className="mt-3 space-y-1 text-sm text-slate-400">
            {points.map((point) => <li key={point.id} className="flex justify-between gap-3">
              <time dateTime={point.date.toISOString()}>{point.date.toLocaleDateString("pt-BR")}</time>
              <span>{format(point.value)} {unit}</span>
            </li>)}
          </ul>
        </>
      )}
    </section>
  );
}
