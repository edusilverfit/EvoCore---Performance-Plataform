import { useEffect, useState } from "react";
import { api } from "../services/api";

export interface DashboardData {
  activeStudents: number;
  monthlyRevenue: number;
  receivedRevenue: number;
  delinquentStudents: number;
  retentionRate: number | null;
  newEnrollmentsThisMonth: number;
  cancellationsThisMonth: number;
  monthlyStudentGrowth: number | null;
  recentStudents: {
    id: string;
    createdAt: string;
    active: boolean;
    user: {
      name: string;
      email: string;
    };
  }[];
  recentAssessments: {
    id: string;
    createdAt: string;
    weight: number | string | null;
    student: {
      id: string;
      user: {
        name: string;
      };
    };
  }[];
  recentPayments: {
    id: string;
    amount: number | string;
    status: string;
    dueDate: string;
    createdAt: string;
    student: {
      id: string;
      user: {
        name: string;
      };
    };
  }[];
  monthlyRevenueHistory: {
    month: string;
    revenue: number;
  }[];
}

export interface AttendanceData {
  date: string;
  day: string;
  attendances: number;
}

export function useDashboard() {

  const [data, setData] =
    useState<DashboardData | null>(
      null
    );

  const [attendanceData, setAttendanceData] = useState<AttendanceData[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState("");

  useEffect(() => {

    async function load() {

      try {
        const response = await api.get(
          "/api/dashboard/financial"
        );

        setData(response.data.data);

        try {
          const attendanceResponse = await api.get(
            "/attendance/last-seven-days"
          );

          setAttendanceData(attendanceResponse.data.data);
        } catch {
          setAttendanceData([]);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar o dashboard"
        );
      } finally {
        setLoading(false);
      }
    }

    load();

  }, []);

  return {
    data,
    loading,
    error,
    attendanceData
  };
}