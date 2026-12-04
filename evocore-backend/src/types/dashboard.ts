export interface MonthlyRevenueHistory {
  month: string;
  revenue: number;
}

export interface FinancialDashboard {
  totalRevenue: number;
  receivedRevenue: number;
  pendingRevenue: number;
  overdueRevenue: number;
  monthlyRevenue: number;
  activeStudents: number;
  delinquentStudents: number;

  monthlyRevenueHistory: MonthlyRevenueHistory[];
}