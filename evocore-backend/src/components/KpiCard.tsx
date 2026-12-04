interface KpiCardProps {
  title: string;
  value: string;
}

export function KpiCard({
  title,
  value,
}: KpiCardProps) {
  return (
    <div
      style={{
        background: "#fff",
        padding: "20px",
        borderRadius: "12px",
        boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
      }}
    >
      <h4>{title}</h4>

      <h2>{value}</h2>
    </div>
  );
}