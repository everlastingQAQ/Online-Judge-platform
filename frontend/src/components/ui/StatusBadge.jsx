const statusStyles = {
  PENDING: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  RUNNING: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  AC: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  WA: "border-rose-400/30 bg-rose-400/10 text-rose-200",
  TLE: "border-fuchsia-400/30 bg-fuchsia-400/10 text-fuchsia-200",
  RE: "border-red-400/30 bg-red-400/10 text-red-200",
  CE: "border-orange-400/30 bg-orange-400/10 text-orange-200",
};

export function StatusBadge({ status = "PENDING" }) {
  return <span className={`status-pill ${statusStyles[status] ?? "border-white/10 bg-white/5 text-slate-200"}`}>{status}</span>;
}
