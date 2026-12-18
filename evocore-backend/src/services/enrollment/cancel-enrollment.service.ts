import { prisma } from "../../lib/prisma";
import { AppError } from "../../errors/AppError";

export async function cancelEnrollmentService(id: string) {
  return prisma.$transaction(async (tx) => {
    // Use the same row lock as billing reconciliation so cancellation cannot
    // race with the creation of a new installment.
    await tx.$queryRaw`
      SELECT "id"
      FROM "enrollments"
      WHERE "id" = ${id}
      FOR UPDATE
    `;

    const enrollment = await tx.enrollment.findUnique({
      where: { id },
    });

    if (!enrollment) {
      throw new AppError("Matrícula não encontrada.", 404);
    }

    const cancelled = await tx.enrollment.update({
      where: { id },
      data: { status: "CANCELLED" },
    });

    // Preserve settled/overdue debt, but cancel unpaid scheduled installments
    // so a cancelled membership cannot leave future invoices outstanding.
    await tx.payment.updateMany({
      where: {
        enrollmentId: id,
        status: "PENDING",
      },
      data: { status: "CANCELLED" },
    });

    return cancelled;
  });
}
