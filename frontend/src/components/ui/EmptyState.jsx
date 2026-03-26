export function EmptyState({ title, description, action }) {
  return (
    <div className="panel flex min-h-56 flex-col items-start justify-center p-8">
      <div className="mb-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">State</div>
      <h2 className="text-xl font-semibold text-[color:var(--theme-title)]">{title}</h2>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
