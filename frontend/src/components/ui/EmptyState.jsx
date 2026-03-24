export function EmptyState({ title, description, action }) {
  return (
    <div className="panel flex min-h-56 flex-col items-start justify-center p-8">
      <div className="mb-3 text-xs font-semibold uppercase tracking-[0.32em] text-[color:var(--theme-accent-soft)]">State</div>
      <h2 className="text-xl font-semibold text-[color:var(--theme-title)]">{title}</h2>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-[color:var(--theme-text-muted)]">{description}</p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}
