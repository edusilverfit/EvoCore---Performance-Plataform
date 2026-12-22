import { useEffect, useState } from "react";
import ManagementLayout from "../../components/ManagementLayout";
import { paymentMethodLabels, type EnrollmentPaymentMethod } from "../../components/PaymentMethodSelect";
import { api } from "../../services/api";
import { getErrorMessage } from "../../utils/toast";

type Invoice = {
  id: string;
  period: string;
  amount: number | string;
  dueDate: string;
  status: "PENDING" | "PAID" | "CANCELLED";
  paymentMethod: EnrollmentPaymentMethod | null;
  pixKey: string | null;
  creditUrl: string | null;
  debitUrl: string | null;
};

function PixQr({ invoiceId }: { invoiceId: string }) {
  const [qr, setQr] = useState<{ image: string; payload: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get<{ data: { image: string; payload: string } | null }>(`/api/platform-invoices/${invoiceId}/pix`)
      .then(({ data }) => { if (active) setQr(data.data); })
      .catch((err: unknown) => { if (active) setError(getErrorMessage(err, "Não foi possível gerar o QR Pix.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [invoiceId]);
  if (loading) return <p role="status" className="mt-3 text-sm">Gerando QR Pix...</p>;
  if (error) return <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>;
  if (!qr) return <p className="mt-3 text-sm text-amber-300">QR Pix aguardando dados do recebedor.</p>;
  return (
    <div className="mt-4">
      <img src={qr.image} alt="QR Code Pix da fatura" className="h-64 w-64 rounded-lg bg-white" />
      <label className="mt-3 block text-sm text-slate-300">Pix copia e cola
        <textarea readOnly value={qr.payload} className="mt-1 block w-full rounded-lg bg-slate-800 p-2 text-xs text-white" />
      </label>
    </div>
  );
}

export default function PlatformBilling() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    api.get<{ data: Invoice[] }>("/api/platform-invoices")
      .then(({ data }) => { if (active) setInvoices(data.data); })
      .catch((err: unknown) => { if (active) setError(getErrorMessage(err, "Não foi possível carregar as faturas.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function chooseMethod(id: string, paymentMethod: EnrollmentPaymentMethod) {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      await api.patch(`/api/platform-invoices/${id}/method`, { paymentMethod });
      setInvoices((items) => items.map((item) => item.id === id ? { ...item, paymentMethod } : item));
    } catch (err) {
      setError(getErrorMessage(err, "Não foi possível salvar a forma de pagamento."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <ManagementLayout title="Assinatura EvoCore" description="Consulte as faturas da sua academia com o EvoCore.">
      {loading && <p role="status">Carregando faturas...</p>}
      {error && <p role="alert" className="mb-4 text-rose-300">{error}</p>}
      {notice && <p role="status" className="mb-4 text-emerald-300">{notice}</p>}
      {!loading && !error && !invoices.length && <p>Nenhuma fatura emitida até o momento.</p>}
      <div className="space-y-4">
        {invoices.map((invoice) => {
          const url = invoice.paymentMethod === "CREDIT_CARD" ? invoice.creditUrl
            : invoice.paymentMethod === "DEBIT_CARD" ? invoice.debitUrl : null;
          return (
            <article key={invoice.id} className="rounded-2xl border border-slate-800 bg-slate-950 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-white">Fatura {invoice.period}</h2>
                <span className="text-sm text-slate-300">{invoice.status === "PAID" ? "Paga" : invoice.status === "CANCELLED" ? "Cancelada" : "Pendente"}</span>
              </div>
              <p className="mt-2 text-xl font-bold text-sky-300">
                {Number(invoice.amount).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
              </p>
              <p className="mt-1 text-sm text-slate-400">Vencimento {invoice.dueDate.slice(0, 10).split("-").reverse().join("/")}</p>
              {invoice.status === "PENDING" && <>
                <label className="mt-4 block text-sm text-slate-300">
                  Forma de pagamento
                  <select value={invoice.paymentMethod ?? ""} disabled={busy !== null}
                    onChange={(event) => void chooseMethod(invoice.id, event.target.value as EnrollmentPaymentMethod)}
                    className="mt-2 block rounded-xl border border-slate-700 bg-slate-800 p-3 text-white">
                    <option value="" disabled>Selecione</option>
                    {Object.entries(paymentMethodLabels).map(([method, label]) => <option key={method} value={method}>{label}</option>)}
                  </select>
                </label>
                {invoice.paymentMethod === "PIX" && (invoice.pixKey
                  ? <div className="mt-3">
                      <p className="break-all text-sm text-slate-300">Chave Pix: {invoice.pixKey}</p>
                      <button type="button" className="mt-2 rounded-lg border border-sky-500/40 px-3 py-2 text-sm text-sky-300"
                        onClick={() => void navigator.clipboard.writeText(invoice.pixKey!).then(
                          () => setNotice("Chave Pix copiada."),
                          () => setError("Não foi possível copiar. Copie a chave exibida.")
                        )}>Copiar chave Pix</button>
                    </div>
                  : <p className="mt-3 text-sm text-amber-300">Solicite a chave Pix ao responsável pelo EvoCore.</p>)}
                {invoice.paymentMethod === "PIX" && invoice.pixKey && <PixQr key={invoice.id} invoiceId={invoice.id} />}
                {invoice.paymentMethod && invoice.paymentMethod !== "PIX" && (url
                  ? <a href={url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block rounded-lg bg-sky-500 px-4 py-2 text-sm font-semibold text-slate-950">Abrir link de pagamento</a>
                  : <p className="mt-3 text-sm text-amber-300">Solicite o link ao responsável pelo EvoCore.</p>)}
                <p className="mt-3 text-xs text-slate-400">O recebimento será registrado pelo responsável após a conferência.</p>
              </>}
            </article>
          );
        })}
      </div>
    </ManagementLayout>
  );
}
