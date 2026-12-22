import { Router } from "express";
import { z } from "zod";
import { authMiddleware } from "../middlewares/auth.middleware";
import { authorize } from "../middlewares/authorize.middleware";
import { prisma } from "../lib/prisma";
import { AppError } from "../errors/AppError";
import { createInvoicePixQr } from "../services/platform/pix-invoice-qr";

const router = Router();
router.use(authMiddleware, authorize(["ADMIN"]));

router.get("/", async (req, res) => {
  const gymId = req.tenant?.gymId;
  if (!gymId) throw new AppError("Academia não identificada.", 400);
  const invoices = await prisma.platformInvoice.findMany({
    where: { gymId },
    orderBy: { dueDate: "desc" },
  });
  return res.json({ success: true, data: invoices });
});

router.patch("/:id/method", async (req, res) => {
  const gymId = req.tenant?.gymId;
  if (!gymId) throw new AppError("Academia não identificada.", 400);
  const { paymentMethod } = z.object({
    paymentMethod: z.enum(["CREDIT_CARD", "DEBIT_CARD", "PIX"]),
  }).parse(req.body);
  const result = await prisma.platformInvoice.updateMany({
    where: { id: String(req.params.id), gymId, status: "PENDING" },
    data: { paymentMethod },
  });
  if (!result.count) throw new AppError("Fatura pendente não encontrada.", 404);
  return res.json({ success: true });
});

router.get("/:id/pix", async (req, res) => {
  const gymId = req.tenant?.gymId;
  if (!gymId) throw new AppError("Academia não identificada.", 400);
  const invoice = await prisma.platformInvoice.findFirst({
    where: { id: String(req.params.id), gymId, status: "PENDING" },
  });
  if (!invoice) throw new AppError("Fatura pendente não encontrada.", 404);
  const name = process.env.PLATFORM_PIX_NAME;
  const city = process.env.PLATFORM_PIX_CITY;
  if (!invoice.pixKey || !name || !city) {
    return res.json({ success: true, data: null });
  }
  const qr = await createInvoicePixQr({
    key: invoice.pixKey, amount: Number(invoice.amount), name, city, invoiceId: invoice.id,
  });
  return res.json({ success: true, data: qr });
});

export { router as platformInvoiceRoutes };
