import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { useDashboard } from "./useDashboard";
import { api } from "../services/api";

vi.mock("../services/api", () => ({
  api: {
    get: vi.fn(),
  },
}));

const mockDashboardData = {
  activeStudents: 120,
  monthlyRevenue: 15000,
  receivedRevenue: 12000,
  delinquentStudents: 8,
  retentionRate: 85,
  newEnrollmentsThisMonth: 15,
  cancellationsThisMonth: 3,
  monthlyStudentGrowth: 10,
  recentStudents: [
    {
      id: "1",
      createdAt: "2026-12-01",
      active: true,
      user: {
        name: "João Silva",
        email: "joao@email.com",
      },
    },
  ],
  recentAssessments: [
    {
      id: "1",
      createdAt: "2026-12-02",
      weight: 75,
      student: {
        id: "1",
        user: {
          name: "João Silva",
        },
      },
    },
  ],
  recentPayments: [
    {
      id: "1",
      amount: 150,
      status: "PAID",
      dueDate: "2026-12-10",
      createdAt: "2026-12-01",
      student: {
        id: "1",
        user: {
          name: "João Silva",
        },
      },
    },
  ],
  monthlyRevenueHistory: [
    {
      month: "Dezembro",
      revenue: 15000,
    },
  ],
};

describe("useDashboard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("deve carregar os dados do dashboard ao inicializar o hook", async () => {
  vi.mocked(api.get)
    .mockResolvedValueOnce({
      data: {
        data: mockDashboardData,
      },
    } as never)
    .mockResolvedValueOnce({
      data: {
        data: [
          {
            date: "2026-12-13",
            day: "Dom",
            attendances: 25,
          },
        ],
      },
    } as never);

  const { result } = renderHook(() => useDashboard());

  expect(result.current.loading).toBe(true);
  expect(result.current.data).toBeNull();
  expect(result.current.error).toBe("");

  await waitFor(() => {
    expect(result.current.loading).toBe(false);
  });

  expect(result.current.data).toEqual(mockDashboardData);
  expect(result.current.error).toBe("");

  expect(result.current.attendanceData).toEqual([
    {
      date: "2026-12-13",
      day: "Dom",
      attendances: 25,
    },
  ]);

  expect(api.get).toHaveBeenCalledWith(
    "/api/dashboard/financial"
  );

  expect(api.get).toHaveBeenCalledWith(
    "/attendance/last-seven-days"
  );

  expect(api.get).toHaveBeenCalledTimes(2);
});

  it("deve apresentar erro quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Erro ao carregar dashboard.")
    );

    const { result } = renderHook(() => useDashboard());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toBeNull();
    expect(result.current.error).toBe(
      "Erro ao carregar dashboard."
    );
  });

  it("deve apresentar mensagem padrão quando o erro não for uma instância de Error", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      "Erro desconhecido"
    );

    const { result } = renderHook(() => useDashboard());

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.data).toBeNull();
    expect(result.current.error).toBe(
      "Não foi possível carregar o dashboard"
    );
  });

  it("deve finalizar o carregamento mesmo quando a API falhar", async () => {
    vi.mocked(api.get).mockRejectedValueOnce(
      new Error("Falha na conexão.")
    );

    const { result } = renderHook(() => useDashboard());

    expect(result.current.loading).toBe(true);

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe("Falha na conexão.");
  });
});