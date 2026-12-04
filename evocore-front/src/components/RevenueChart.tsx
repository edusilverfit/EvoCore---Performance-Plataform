import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

type RevenuePoint = {
  month: string;
  revenue: number;
};

interface RevenueChartProps {
  data: RevenuePoint[];
}

export default function RevenueChart({
  data,
}: RevenueChartProps) {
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
        Receita Mensal
      </h2>

      <ResponsiveContainer
        width="100%"
        height="85%"
      >
        <AreaChart data={data}>
          <defs>
            <linearGradient
              id="revenueGradient"
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop
                offset="5%"
                stopColor="#38BDF8"
                stopOpacity={0.8}
              />

              <stop
                offset="95%"
                stopColor="#38BDF8"
                stopOpacity={0}
              />
            </linearGradient>
          </defs>

          <CartesianGrid
            stroke="#1e293b"
            strokeDasharray="3 3"
          />

          <XAxis
            dataKey="month"
            stroke="#94a3b8"
          />

          <YAxis
            stroke="#94a3b8"
          />

          <Tooltip />

          <Area
            type="monotone"
            dataKey="revenue"
            stroke="#38BDF8"
            fill="url(#revenueGradient)"
            strokeWidth={3}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}