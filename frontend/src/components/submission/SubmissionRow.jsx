import { Link } from "react-router-dom";

import { StatusBadge } from "../ui/StatusBadge";
import { formatDateTime, formatDurationMs, formatLanguage, formatMemoryKb } from "../../utils/format";

export function SubmissionRow({ submission, showAuthor = false, canOpen = true }) {
  const rowClassName = "grid items-center border-b border-[color:var(--theme-panel-border)] px-4 py-3 text-sm transition";
  const gridClassName = showAuthor
    ? "grid-cols-[110px_180px_minmax(220px,1.3fr)_150px_130px_110px_110px_170px]"
    : "grid-cols-[110px_minmax(220px,1.4fr)_150px_130px_110px_110px_170px]";
  const content = (
    <>
      <div>
        <div className="font-mono text-[color:var(--theme-text)]">#{submission.id}</div>
      </div>

      {showAuthor ? (
        <div className="min-w-0">
          <div className="truncate font-semibold text-[color:var(--theme-title)]">{submission.author_username ?? `User #${submission.user_id}`}</div>
          <div className="mt-1 truncate text-xs text-[color:var(--theme-text-muted)]">{submission.user_id ? `UID ${submission.user_id}` : "--"}</div>
        </div>
      ) : null}

      <div className="min-w-0">
        <div className="truncate font-semibold text-[color:var(--theme-title)]">{submission.problem_title ?? submission.problemTitle ?? `Problem #${submission.problem_id}`}</div>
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
    <Link
      to={`/submissions/${submission.id}`}
      className={`${rowClassName} ${gridClassName} hover:bg-[color:var(--theme-hover-bg)]`}
    >
      {content}
    </Link>
  );
}
