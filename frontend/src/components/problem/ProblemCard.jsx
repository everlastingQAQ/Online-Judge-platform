import { Link } from "react-router-dom";

import { buildProblemPath } from "../../utils/problemUrls";

export function ProblemCard({ problem }) {
  return (
    <Link
      to={buildProblemPath(problem)}
      className={[
        "panel group block p-6 transition hover:-translate-y-1 hover:border-sky-300/25 hover:bg-[color:var(--theme-hover-bg)]",
        problem.is_solved ? "problem-card-solved" : "",
      ].join(" ")}
    >
      <div className="mb-4 flex items-center justify-between gap-4">
        <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-muted)]">{problem.public_id ?? problem.domjudge_problem_id ?? problem.slug ?? problem.id}</div>
        <div className="flex items-center gap-2">
          {problem.is_solved ? (
            <div className="rounded-full border border-emerald-500/45 bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-200">
              已通过
            </div>
          ) : null}
          <div className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1 text-xs text-[color:var(--theme-text)]">{problem.difficulty}</div>
        </div>
      </div>
      <h3 className="text-lg font-semibold text-[color:var(--theme-title)] transition group-hover:text-[color:var(--theme-accent-soft)]">{problem.title}</h3>
      {problem.tags?.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {problem.tags.slice(0, 4).map((tag) => (
            <span key={tag} className="rounded-full border border-[color:var(--theme-panel-border)] px-2.5 py-1 text-[11px] text-[color:var(--theme-text)]">
              #{tag}
            </span>
          ))}
        </div>
      ) : null}
      <div className="mt-6 flex items-center gap-4 text-xs text-[color:var(--theme-muted)]">
        <span>{problem.time_limit_ms} ms</span>
        <span>{problem.memory_limit_mb} MB</span>
        <span className={problem.is_solved ? "font-semibold text-emerald-700 dark:text-emerald-300" : "text-[color:var(--theme-muted)]"}>
          {problem.is_solved ? "已通过" : "未通过"}
        </span>
      </div>
    </Link>
  );
}
