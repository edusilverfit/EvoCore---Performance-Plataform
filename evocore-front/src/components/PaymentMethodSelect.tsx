export type EnrollmentPaymentMethod = "CREDIT_CARD" | "DEBIT_CARD" | "PIX";

export const paymentMethodLabels: Record<EnrollmentPaymentMethod, string> = {
  CREDIT_CARD: "Cartão de crédito",
  DEBIT_CARD: "Débito",
  PIX: "Pix",
};

export default function PaymentMethodSelect({
  value,
  onChange,
}: {
  value: EnrollmentPaymentMethod | "";
  onChange: (value: EnrollmentPaymentMethod | "") => void;
}) {
  return (
    <label className="mt-4 block">
      <span className="mb-2 block text-sm font-medium text-slate-300">Forma de pagamento</span>
      <select
        required
        value={value}
        onChange={(event) => onChange(event.target.value as EnrollmentPaymentMethod | "")}
        className="w-full rounded-xl border border-slate-700 bg-slate-800 p-3 text-white"
      >
        <option value="">Selecione a forma de pagamento</option>
        {Object.entries(paymentMethodLabels).map(([method, label]) => (
          <option key={method} value={method}>{label}</option>
        ))}
      </select>
    </label>
  );
}
