import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DashboardData } from "../../hooks/useDashboard";
import FinancialDashboard from "./index";

const { useDashboardMock } = vi.hoisted(() => ({
  useDashboardMock: vi.fn(),
}));

vi.mock("../../hooks/useDashboard", () => ({ useDashboard: useDashboardMock }));
vi.mock("../../components/ManagementLayout", () => ({
  default: ({ title, children }: { title: string; children: ReactNode }) => (
    <main><h1>{title}</h1>{children}</main>
  ),
}));
vi.mock("../../components/RevenueChart", () => ({
  default: () => <div>Gráfico de receita</div>,
}));

const data: DashboardData = {
  activeStudents: 32,
  monthlyRevenue: 2500,
  receivedRevenue: 12500,
  pendingRevenue: 850,
  overdueRevenue: 320,
  delinquentStudents: 3,
  retentionRate: 91.5,
  newEnrollmentsThisMonth: 5,
  cancellationsThisMonth: 1,
  monthlyStudentGrowth: 4.2,
  recentStudents: [],
  recentAssessments: [],
  recentPayments: [{
    id: "payment-1",
    amount: 150,
    status: "OVERDUE",
    dueDate: "2026-12-20T12:00:00.000Z",
    createdAt: "2026-12-01T12:00:00.000Z",
    student: { id: "student-1", user: { name: "Ana Silva" } },
  }],
  paymentReconciliationItems: [{
    id: "attempt-1",
    reason: "chargeback_review_required",
    updatedAt: "2026-12-21T12:00:00.000Z",
    payment: {
      id: "payment-2",
      amount: 92.5,
      status: "PAID",
      dueDate: "2026-12-20T00:00:00.000Z",
      studentName: "Bruno Costa",
    },
  }],
  monthlyRevenueHistory: [],
};

describe("FinancialDashboard", () => {
  beforeEach(() => {
    useDashboardMock.mockReturnValue({ data, loading: false, error: "" });
  });

  it("shows financial KPIs and recent payment activity", () => {
    render(<FinancialDashboard />);

    expect(screen.getByRole("heading", { name: "Dashboard Financeiro" })).toBeInTheDocument();
    expect(screen.getByText("Receita recebida no mês")).toBeInTheDocument();
    expect(screen.getByText("Receita recebida no mês").parentElement).toHaveTextContent("R$ 2.500,00");
    expect(screen.getByText("Em aberto")).toBeInTheDocument();
    expect(screen.getByText("Em atraso")).toBeInTheDocument();
    expect(screen.getByText("Ana Silva")).toBeInTheDocument();
    expect(screen.getByText("Atrasado")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Revisão manual de pagamentos" })).toBeInTheDocument();
    expect(screen.getByText("Contestação / chargeback")).toBeInTheDocument();
    expect(screen.getByText("Bruno Costa")).toBeInTheDocument();
  });

  it("shows a loading state", () => {
    useDashboardMock.mockReturnValue({ data: null, loading: true, error: "" });
    render(<FinancialDashboard />);
    expect(screen.getByRole("status")).toHaveTextContent("Carregando indicadores financeiros...");
  });

  it("shows an error state", () => {
    useDashboardMock.mockReturnValue({ data: null, loading: false, error: "Falha ao carregar" });
    render(<FinancialDashboard />);
    expect(screen.getByRole("alert")).toHaveTextContent("Falha ao carregar");
  });

  it("shows an empty state when there are no recent payments", () => {
    useDashboardMock.mockReturnValue({
      data: { ...data, recentPayments: [] },
      loading: false,
      error: "",
    });
    render(<FinancialDashboard />);
    expect(screen.getByText("Nenhuma cobrança registrada.")).toBeInTheDocument();
  });
});
