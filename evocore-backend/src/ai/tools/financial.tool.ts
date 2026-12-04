import { z } from "zod";
import { prisma } from "../../lib/prisma";

const monthSchema = z.number().int().min(1).max(12).optional();
const yearSchema = z.number().int().min(2000).max(2100).optional();

export const monthlyRevenueInputSchema = z
  .object({
    month: monthSchema,
    year: yearSchema,
  })
  .strict();

export async function getMonthlyRevenue(
  input: { month?: number; year?: number } = {}
) {
  const { month, year } = monthlyRevenueInputSchema.parse(input);
  const now = new Date();
  const selectedMonth = month ?? now.getMonth() + 1;
  const selectedYear = year ?? now.getFullYear();
  const start = new Date(selectedYear, selectedMonth - 1, 1);
  const end = new Date(selectedYear, selectedMonth, 1);

  const result = await prisma.payment.aggregate({
    where: {
      status: "PAID",
      paidAt: {
        gte: start,
        lt: end,
      },
    },
    _sum: { amount: true },
    _count: { _all: true },
  });

  const amount = Number(result._sum.amount ?? 0);

  return {
    year: selectedYear,
    month: selectedMonth,
    currency: "BRL",
    totalRevenue: Number(amount.toFixed(2)),
    paymentsCount: result._count._all,
  };
}
