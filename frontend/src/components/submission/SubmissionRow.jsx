import { Link, useNavigate } from "react-router-dom";

import { StatusBadge } from "../ui/StatusBadge";
import { formatDateTime, formatDurationMs, formatLanguage, formatMemoryKb } from "../../utils/format";
import { buildProblemPath } from "../../utils/problemUrls";

export function SubmissionRow({ submission, showAuthor = false, canOpen = true }) {
  const navigate = useNavigate();
  const rowClassName = "grid items-center border-b border-[color:var(--theme-panel-border)] px-4 py-3 text-sm transition";
  const gridClassName = showAuthor
    ? "grid-cols-[110px_180px_minmax(220px,1.3fr)_190px_130px_110px_110px_170px]"
    : "grid-cols-[110px_minmax(220px,1.4fr)_190px_130px_110px_110px_170px]";
  const problemPath = buildProblemPath({
    domjudge_problem_id: submission.problem_public_id,
    public_id: submission.problem_public_id,
    slug: submission.problem_slug,
    id: submission.problem_id,
  });
  const content = (
    <>
      <div>
        <div className="font-mono text-[color:var(--theme-text)]">#{submission.id}</div>
      </div>

      {showAuthor ? (
        <div className="min-w-0">
          <Link
            to={submission.author_username ? `/users/${encodeURIComponent(submission.author_username)}` : "#"}
            className="block truncate font-semibold text-[color:var(--theme-title)] transition hover:text-[color:var(--theme-accent-soft)] hover:underline"
            onClick={(event) => {
              if (!submission.author_username) {
                event.preventDefault();
              }
              event.stopPropagation();
            }}
          >
            {submission.author_username ?? `User #${submission.user_id}`}
          </Link>
          <div className="mt-1 truncate text-xs text-[color:var(--theme-text-muted)]">{submission.user_id ? `UID ${submission.user_id}` : "--"}</div>
        </div>
      ) : null}

      <div className="min-w-0">
        <Link
          to={problemPath}
          className="block truncate font-semibold text-[color:var(--theme-title)] transition hover:text-[color:var(--theme-accent-soft)] hover:underline"
          onClick={(event) => {
            event.stopPropagation();
          }}
        >
          {submission.problem_title ?? submission.problemTitle ?? `Problem #${submission.problem_id}`}
        </Link>
        <div className="mt-1 truncate text-xs text-[color:var(--theme-text-muted)]">
          {submission.contest_title ? submission.contest_title : submission.problem_slug ?? "--"}
        </div>
      </div>

      <div className="text-[color:var(--theme-text)]">{submission.languageLabel ?? formatLanguage(submission.language)}</div>
      <div><StatusBadge status={submission.status} /></div>
      <div className="text-[color:var(--theme-text)]">{formatDurationMs(submission.max_execution_time_ms)}</div>
      <div className="text-[color:var(--theme-text)]">{formatMemoryKb(submission.max_memory_kb)}</div>
      <div className="text-xs text-[color:var(--theme-text-muted)]">{submission.createdAtLabel ?? formatDateTime(submission.created_at)}</div>
    </>
  );

  if (!canOpen) {
    return <div className={`${rowClassName} ${gridClassName} cursor-default hover:bg-[color:var(--theme-hover-bg)]`}>{content}</div>;
  }

  return (
    <div
      role="link"
      tabIndex={0}
      onClick={() => navigate(`/submissions/${submission.id}`)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          navigate(`/submissions/${submission.id}`);
        }
      }}
      className={`${rowClassName} ${gridClassName} submission-row-link hover:bg-[color:var(--theme-hover-bg)]`}
    >
      {content}
    </div>
  );
}
