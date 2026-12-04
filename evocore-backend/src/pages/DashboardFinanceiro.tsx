import { useEffect, useState } from "react";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

import { KpiCard } from "../components/KpiCard";

import { getFinancialDashboard } from "../services/dashboard.service";

import { FinancialDashboard } from "../types/dashboard";

const COLORS = [
  "#22c55e",
  "#facc15",
  "#ef4444",
];

export function DashboardFinanceiro() {
  const [dashboard, setDashboard] =
    useState<FinancialDashboard | null>(
      null
    );

  useEffect(() => {
    async function loadData() {
      const data =
        await getFinancialDashboard();

      setDashboard(data);
    }

    loadData();
  }, []);

  if (!dashboard) {
    return <h1>Carregando...</h1>;
  }

  const paymentStatusData = [
    {
      name: "Recebido",
      value:
        dashboard.receivedRevenue,
    },
    {
      name: "Pendente",
      value:
        dashboard.pendingRevenue,
    },
    {
      name: "Inadimplente",
      value:
        dashboard.overdueRevenue,
    },
  ];

  return (
    <div
      style={{
        padding: 32,
      }}
    >
      <h1>
        Dashboard Financeiro
      </h1>

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(4,1fr)",
          gap: 20,
          marginTop: 24,
        }}
      >
        <KpiCard
          title="Receita Total"
          value={`R$ ${dashboard.totalRevenue}`}
        />

        <KpiCard
          title="Receita do Mês"
          value={`R$ ${dashboard.monthlyRevenue}`}
        />

        <KpiCard
          title="Alunos Ativos"
          value={String(
            dashboard.activeStudents
          )}
        />

        <KpiCard
          title="Inadimplentes"
          value={String(
            dashboard.delinquentStudents
          )}
        />
      </div>

      <div
        style={{
          marginTop: 40,
          display: "grid",
          gridTemplateColumns:
            "2fr 1fr",
          gap: 24,
        }}
      >
        <div
          style={{
            background: "#fff",
            borderRadius: 12,
            padding: 20,
          }}
        >
          <h3>
            Receita Mensal
          </h3>

          <ResponsiveContainer
            width="100%"
            height={300}
          >
            <LineChart
              data={
                dashboard.monthlyRevenueHistory
              }
            >
              <CartesianGrid
                strokeDasharray="3 3"
              />

              <XAxis
                dataKey="month"
              />

              <YAxis />

              <Tooltip />

              <Line
                type="monotone"
                dataKey="revenue"
                stroke="#2563eb"
                strokeWidth={3}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div
          style={{
            background: "#fff",
            borderRadius: 12,
            padding: 20,
          }}
        >
          <h3>
            Situação Financeira
          </h3>

          <ResponsiveContainer
            width="100%"
            height={300}
          >
            <PieChart>
              <Pie
                data={
                  paymentStatusData
                }
                dataKey="value"
                nameKey="name"
                outerRadius={90}
              >
                {paymentStatusData.map(
                  (_, index) => (
                    <Cell
                      key={index}
                      fill={
                        COLORS[index]
                      }
                    />
                  )
                )}
              </Pie>

              <Tooltip />

              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}