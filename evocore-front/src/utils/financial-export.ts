type PaymentRow = {
  student: { user: { name: string } };
  dueDate: string;
  amount: number | string;
  status: string;
};

function csvText(value: string) {
  const text = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${text.replace(/"/g, '""')}"`;
}

export function financialCsv(rows: PaymentRow[], labels: Record<string, string>) {
  const lines = [["Aluno", "Vencimento", "Valor (BRL)", "Status"].map(csvText).join(";")];
  for (const row of rows) {
    const date = new Date(row.dueDate);
    const amount = Number(row.amount);
    lines.push([
      csvText(row.student.user.name),
      csvText(Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("pt-BR")),
      Number.isFinite(amount) ? amount.toFixed(2).replace(".", ",") : "",
      csvText(labels[row.status] ?? "Indefinido"),
    ].join(";"));
  }
  return `\uFEFF${lines.join("\r\n")}`;
}

