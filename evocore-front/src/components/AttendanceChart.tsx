import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type AttendancePoint = {
  day: string;
  attendances: number;
};

interface AttendanceChartProps {
  data: AttendancePoint[];
}

export default function AttendanceChart({
  data,
}: AttendanceChartProps) {
  return (
    <div
      className="
        bg-slate-950
        border
        border-slate-800
        rounded-3xl
        p-6
        h-[420px]
      "
    >
      <h2
        className="
          text-xl
          font-bold
          text-white
          mb-6
        "
      >
        Frequência da Academia
      </h2>

      <ResponsiveContainer
        width="100%"
        height="85%"
      >
        <BarChart data={data}>

          <CartesianGrid
            stroke="#1e293b"
            strokeDasharray="3 3"
          />

          <XAxis
            dataKey="day"
            stroke="#94a3b8"
          />

          <YAxis
            stroke="#94a3b8"
          />

          <Tooltip />

          <Bar
            dataKey="attendances"
            radius={[8, 8, 0, 0]}
            fill="#22C55E"
          />

        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}