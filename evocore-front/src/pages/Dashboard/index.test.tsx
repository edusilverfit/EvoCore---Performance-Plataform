import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DashboardData } from "../../hooks/useDashboard";
import Dashboard from "./index";

const { useDashboardMock } = vi.hoisted(() => ({
  useDashboardMock: vi.fn(),
}));

vi.mock("../../hooks/useDashboard", () => ({
  useDashboard: useDashboardMock,
}));

vi.mock("../../components/sidebar", () => ({
  default: () => <nav aria-label="Sidebar" />,
}));

vi.mock("../../components/AnalyticsCard", () => ({
  default: ({ title, value }: { title: string; value: string }) => (
    <article>
      <h3>{title}</h3>
      <p>{value}</p>
    </article>
  ),
}));

vi.mock("../../components/RevenueChart", () => ({
  default: () => <div>Revenue chart</div>,
}));

vi.mock("../../components/AttendanceChart", () => ({
  default: () => <div>Attendance chart</div>,
}));

vi.mock("react-router-dom", () => ({
  Link: ({
    to,
    children,
  }: {
    to: string;
    children: React.ReactNode;
  }) => <a href={to}>{children}</a>,
}));

vi.mock("lucide-react", () => {
  const Icon = () => null;
  return {
    Users: Icon,
    DollarSign: Icon,
    Activity: Icon,
    AlertCircle: Icon,
    Percent: Icon,
    UserPlus: Icon,
    UserMinus: Icon,
    TrendingUp: Icon,
  };
});

const dashboardData: DashboardData = {
  activeStudents: 24,
  monthlyRevenue: 1200,
  receivedRevenue: 900,
  delinquentStudents: 2,
  retentionRate: 92.5,
  newEnrollmentsThisMonth: 4,
  cancellationsThisMonth: 1,
  monthlyStudentGrowth: 8.3,
  recentStudents: [
    {
      id: "student-1",
      createdAt: "2025-01-15T12:00:00.000Z",
      active: true,
      user: { name: "Ana Silva", email: "ana@example.test" },
    },
  ],
  recentAssessments: [
    {
      id: "assessment-1",
      createdAt: "2025-01-15T12:00:00.000Z",
      weight: 65,
      student: {
        id: "student-1",
        user: { name: "Ana Silva" },
      },
    },
  ],
  recentPayments: [
    {
      id: "payment-1",
      amount: 150,
      status: "PAID",
      dueDate: "2025-01-20T12:00:00.000Z",
      createdAt: "2025-01-15T12:00:00.000Z",
      student: {
        id: "student-1",
        user: { name: "Ana Silva" },
      },
    },
  ],
  monthlyRevenueHistory: [],
  paymentReconciliationItems: [],
};

describe("Dashboard", () => {
  beforeEach(() => {
    localStorage.setItem("user", JSON.stringify({ name: "Eduardo" }));
    useDashboardMock.mockReturnValue({
      data: dashboardData,
      loading: false,
      error: "",
    });
  });

  it("shows a loading message while dashboard metrics load", () => {
    useDashboardMock.mockReturnValue({
      data: null,
      loading: true,
      error: "",
    });

    render(<Dashboard />);

    expect(screen.getByText("Carregando métricas...")).toBeInTheDocument();
  });

  it("shows dashboard metrics, advanced KPIs, and recent records", () => {
    render(<Dashboard />);

    expect(screen.getByRole("heading", { name: "Bem-vindo, Eduardo" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "KPIs Avançados" })).toBeInTheDocument();
    expect(screen.getByText("Taxa de Retenção")).toBeInTheDocument();
    expect(screen.getByText("92,5%")).toBeInTheDocument();
    expect(screen.getByText("Últimos alunos")).toBeInTheDocument();
    expect(screen.getByText("Últimas avaliações")).toBeInTheDocument();
    expect(screen.getByText("Pagamentos recentes")).toBeInTheDocument();
    expect(screen.getAllByText("Ana Silva")).toHaveLength(3);
  });

  it("should display the default username when no name is stored", () => {
  localStorage.setItem("user", JSON.stringify({}));

  render(<Dashboard />);

  expect(
    screen.getByRole("heading", { name: "Bem-vindo, Usuário" })
  ).toBeInTheDocument();
});

it("should display the default username when stored user JSON is invalid", () => {
  localStorage.setItem("user", "{invalid-json");

  render(<Dashboard />);

  expect(
    screen.getByRole("heading", { name: "Bem-vindo, Usuário" })
  ).toBeInTheDocument();
});

it("should display an error when dashboard loading fails", () => {
  useDashboardMock.mockReturnValue({
    data: null,
    loading: false,
    error: "Erro ao carregar métricas",
  });

  render(<Dashboard />);

  expect(screen.getByRole("alert")).toHaveTextContent(
    "Erro ao carregar métricas"
  );
});

it("should display fallback values when advanced KPIs are unavailable", () => {
  useDashboardMock.mockReturnValue({
    data: {
      ...dashboardData,
      retentionRate: null,
      monthlyStudentGrowth: null,
      newEnrollmentsThisMonth: null,
      cancellationsThisMonth: null,
    },
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getAllByText("—")).toHaveLength(2);
});

it("should display empty messages when there are no recent records", () => {
  useDashboardMock.mockReturnValue({
    data: {
      ...dashboardData,
      recentStudents: [],
      recentAssessments: [],
      recentPayments: [],
    },
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getByText("Nenhum aluno cadastrado.")).toBeInTheDocument();
  expect(screen.getByText("Nenhuma avaliação registrada.")).toBeInTheDocument();
  expect(screen.getByText("Nenhum pagamento registrado.")).toBeInTheDocument();
});

it("should display a fallback when assessment weight is null", () => {
  useDashboardMock.mockReturnValue({
    data: {
      ...dashboardData,
      recentAssessments: [
        {
          ...dashboardData.recentAssessments[0],
          weight: null,
        },
      ],
    },
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getByText("Peso: —")).toBeInTheDocument();
});

it("should display a fallback when a record has an invalid date", () => {
  useDashboardMock.mockReturnValue({
    data: {
      ...dashboardData,
      recentStudents: [
        {
          ...dashboardData.recentStudents[0],
          createdAt: "data-invalida",
        },
      ],
    },
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getByText("—")).toBeInTheDocument();
});

it("should display the correct labels for different payment statuses", () => {
  const { rerender } = render(<Dashboard />);

  const statuses = [
    { status: "OVERDUE", label: "Atrasado" },
    { status: "CANCELLED", label: "Cancelado" },
    { status: "PENDING", label: "Pendente" },
    { status: "REFUNDED", label: "Reembolsado" },
  ] as const;

  statuses.forEach(({ status, label }) => {
    useDashboardMock.mockReturnValue({
      data: {
        ...dashboardData,
        recentPayments: [
          {
            ...dashboardData.recentPayments[0],
            status,
          },
        ],
      },
      loading: false,
      error: "",
    });

    rerender(<Dashboard />);

    expect(screen.getByText(label)).toBeInTheDocument();
  });
});

it("should display the default username when no user is stored", () => {
  localStorage.removeItem("user");

  render(<Dashboard />);

  expect(
    screen.getByRole("heading", { name: "Bem-vindo, Usuário" })
  ).toBeInTheDocument();
});

it("should display monthly growth without a plus sign when the value is zero", () => {
  useDashboardMock.mockReturnValue({
    data: {
      ...dashboardData,
      monthlyStudentGrowth: 0,
    },
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getByText("0%")).toBeInTheDocument();
});

it("should display negative monthly growth without a plus sign", () => {
  useDashboardMock.mockReturnValue({
    data: {
      ...dashboardData,
      monthlyStudentGrowth: -3.5,
    },
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getByText("-3,5%")).toBeInTheDocument();
});

it("should display default metric values when dashboard data is null", () => {
  useDashboardMock.mockReturnValue({
    data: null,
    loading: false,
    error: "",
  });

  render(<Dashboard />);

  expect(screen.getByText("Alunos Ativos")).toBeInTheDocument();
  expect(screen.getByText("Receita Mensal")).toBeInTheDocument();
  expect(screen.getByText("Receita Recebida")).toBeInTheDocument();
  expect(screen.getByText("Inadimplentes")).toBeInTheDocument();

  expect(screen.getAllByText("0")).toHaveLength(4);
});
});
