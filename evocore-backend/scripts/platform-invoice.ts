import { parseArgs } from "node:util";
import { z } from "zod";
import { prisma } from "../src/lib/prisma";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    gym: { type: "string" }, period: { type: "string" },
    amount: { type: "string" }, due: { type: "string" },
    pix: { type: "string" }, credit: { type: "string" },
    debit: { type: "string" }, id: { type: "string" },
  },
});

const optionalLink = z.string().url().refine((url) => new URL(url).protocol === "https:").optional();
const issueSchema = z.object({
  gym: z.string().uuid(),
  period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
  amount: z.string().regex(/^(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/).refine((v) => Number(v) > 0),
  due: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((v) => {
    const date = new Date(`${v}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === v;
  }),
  pix: z.string().trim().min(1).optional(),
  credit: optionalLink,
  debit: optionalLink,
});

async function main() {
  if (positionals[0] === "list") {
    const gyms = await prisma.gym.findMany({ select: { id: true, name: true } });
    const invoices = await prisma.platformInvoice.findMany({
      select: { id: true, gymId: true, period: true, amount: true, dueDate: true, status: true, paymentMethod: true },
      orderBy: { dueDate: "desc" },
    });
    console.log(JSON.stringify({ gyms, invoices }, null, 2));
  } else if (positionals[0] === "issue") {
    const dueDay = z.coerce.number().int().min(1).max(28).parse(process.env.PLATFORM_DUE_DAY ?? 10);
    const input = issueSchema.parse({
      ...values,
      amount: values.amount ?? process.env.PLATFORM_MONTHLY_PRICE,
      pix: values.pix ?? (process.env.PLATFORM_PIX_KEY || undefined),
      due: values.due ?? (values.period ? `${values.period}-${String(dueDay).padStart(2, "0")}` : undefined),
    });
    if (!input.pix && !input.credit && !input.debit) {
      throw new Error("Informe ao menos uma chave Pix ou link de pagamento.");
    }
    const invoice = await prisma.platformInvoice.create({
      data: {
        gymId: input.gym, period: input.period, amount: input.amount,
        dueDate: new Date(`${input.due}T12:00:00.000Z`),
        pixKey: input.pix, creditUrl: input.credit, debitUrl: input.debit,
      },
      select: { id: true, period: true, amount: true, status: true },
    });
    console.log(JSON.stringify(invoice, null, 2));
  } else if (positionals[0] === "confirm") {
    const id = z.string().uuid().parse(values.id);
    const result = await prisma.platformInvoice.updateMany({
      where: { id, status: "PENDING" }, data: { status: "PAID", paidAt: new Date() },
    });
    if (!result.count) throw new Error("Fatura pendente não encontrada.");
    console.log("Recebimento confirmado.");
  } else {
    throw new Error("Use list, issue ou confirm.");
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao processar fatura.");
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
