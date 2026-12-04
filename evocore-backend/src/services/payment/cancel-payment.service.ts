import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

export async function cancelPaymentService(
  id: string
) {
  const payment =
    await prisma.payment.findUnique({
      where: {
        id,
      },
    });

  if (!payment) {
    throw new AppError(
      "Pagamento não encontrado.",
      404
    );
  }

  return prisma.payment.update({
    where: {
      id,
    },

    data: {
      status: "CANCELLED",
    },
  });
}