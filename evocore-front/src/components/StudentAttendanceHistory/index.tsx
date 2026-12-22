import { useEffect, useMemo, useState } from "react";
import { api } from "../../services/api";
import { downloadCsv } from "../../utils/download-csv";

type Attendance = { id: string; checkInAt: string };

function monthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export default function StudentAttendanceHistory({ studentId }: { studentId: string }) {
  const [records, setRecords] = useState<Attendance[]>([]);
  const [month, setMonth] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setRecords([]);
    setMonth("");
    api.get<{ data: Attendance[] }>(`/attendance/student/${encodeURIComponent(studentId)}`)
      .then((response) => {
        if (active) setRecords(response.data.data.filter((item) =>
          Number.isFinite(new Date(item.checkInAt).getTime())
        ).sort((a, b) => new Date(b.checkInAt).getTime() - new Date(a.checkInAt).getTime()));
      })
      .catch(() => {
        if (active) setError("Não foi possível carregar o histórico de frequência.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [studentId, attempt]);

  const months = useMemo(() => [...new Set(records.map((record) =>
    monthKey(new Date(record.checkInAt))
  ))].sort().reverse(), [records]);
  const visible = month ? records.filter((record) => monthKey(new Date(record.checkInAt)) === month) : records;

  function exportHistory() {
    const lines = ["Data;Horário"];
    for (const record of visible) {
      const date = new Date(record.checkInAt);
      lines.push(`${date.toLocaleDateString("pt-BR")};${date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`);
    }
    downloadCsv(`\uFEFF${lines.join("\r\n")}`, `frequencia-${month || "todos"}.csv`);
  }

  return (
    <section id="frequencia" className="mt-10 scroll-mt-20 space-y-4">
      <h2 className="text-2xl font-bold">Frequência</h2>
      <div className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
        {loading ? <p role="status" className="text-slate-400">Carregando frequência...</p> : error ? (
          <div>
            <p role="alert" className="text-red-300">{error}</p>
            <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-3 rounded-lg border border-slate-700 px-4 py-2 text-sm">Tentar novamente</button>
          </div>
        ) : records.length === 0 ? <p className="text-slate-400">Nenhum check-in registrado.</p> : (
          <>
            <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
              <p className="text-sm text-slate-300">{visible.length} {visible.length === 1 ? "check-in" : "check-ins"}</p>
              <label className="text-sm text-slate-400">Mês
                <select value={month} onChange={(event) => setMonth(event.target.value)} className="mt-1 block rounded-lg border border-slate-700 bg-slate-900 p-2 text-white">
                  <option value="">Todos os meses</option>
                  {months.map((key) => {
                    const [year, number] = key.split("-").map(Number);
                    return <option key={key} value={key}>{new Date(year, number - 1, 1).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}</option>;
                  })}
                </select>
              </label>
              <button type="button" onClick={exportHistory} disabled={!visible.length}
                className="rounded-lg border border-sky-500/40 px-4 py-2 text-sm font-semibold text-sky-300 disabled:opacity-50">
                Exportar frequência CSV
              </button>
            </div>
            <ul className="divide-y divide-slate-800">
              {visible.map((record) => <li key={record.id} className="flex justify-between gap-3 py-3 text-sm">
                <span className="text-slate-300">Check-in</span>
                <time dateTime={record.checkInAt} className="text-slate-400">{new Date(record.checkInAt).toLocaleString("pt-BR")}</time>
              </li>)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
