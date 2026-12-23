export default function StatCard({ label, value, hint }) {
  return (
    <div className="card">
      <div className="text-cream/70 text-sm">{label}</div>
      <div className="font-display font-semibold text-4xl mt-1">{value}</div>
      {hint && <div className="text-cream/60 text-sm mt-1">{hint}</div>}
    </div>
  );
}
