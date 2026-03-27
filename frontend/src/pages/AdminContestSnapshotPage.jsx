import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { AvatarBadge } from "../components/user/AvatarBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchAdminContestScoreboardSnapshot } from "../services/contests";
import { formatDateTime } from "../utils/format";

function buildProblemLetters(items) {
  return items.map((item, index) => ({
    problemId: item.problem_id,
    label: String.fromCharCode(65 + index),
    title: item.problem_title,
    slug: item.problem_slug,
  }));
}

function renderProblemCell(problem) {
  if (problem.status === "AC") {
    return (
      <div className="text-center text-xs leading-5 text-emerald-700 dark:text-emerald-300">
        <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
          +{problem.wrong_submission_count > 0 ? problem.wrong_submission_count : ""}
        </div>
        <div className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80">{problem.penalty_minutes ?? 0}</div>
      </div>
    );
  }

  if (problem.status === "FROZEN") {
    return <div className="text-center text-sm font-semibold text-fuchsia-700 dark:text-fuchsia-200">?</div>;
  }

  if (problem.status === "ATTEMPTED") {
    return <div className="text-center text-sm font-semibold text-rose-700 dark:text-rose-200">-{problem.submission_count}</div>;
  }

  return <div className="text-center text-sm text-[color:var(--theme-muted)]">.</div>;
}

export function AdminContestSnapshotPage() {
  const { id, snapshotId } = useParams();
  const [leaderboard, setLeaderboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadSnapshot() {
      try {
        const data = await fetchAdminContestScoreboardSnapshot(id, snapshotId);
        if (!cancelled) {
          setLeaderboard(data);
          setError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError.message);
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    loadSnapshot();
    return () => {
      cancelled = true;
    };
  }, [id, snapshotId]);

  const problemHeaders = useMemo(
    () => buildProblemLetters(leaderboard?.items?.[0]?.problems ?? []),
    [leaderboard],
  );

  return (
    <div>
      <PageHeader
        eyebrow="Contest Snapshot"
        title={leaderboard?.contest_title ? `${leaderboard.contest_title} 榜单快照` : "历史榜单快照"}
        description="这里展示管理员揭榜时固化保存的历史榜单。内容不随当前比赛状态变化。"
        actions={
          <Link className="ghost-button" to={`/admin/contests/${id}`}>
            返回比赛管理
          </Link>
        }
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">历史榜单快照加载中...</div>
      ) : error ? (
        <EmptyState title="历史榜单快照加载失败" description={error} />
      ) : !leaderboard?.items?.length ? (
        <EmptyState title="快照里还没有有效提交" description="这份历史快照没有包含任何榜单记录。" />
      ) : (
        <div className="panel overflow-hidden p-0">
          <div className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-6 py-4 text-sm text-[color:var(--theme-text)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>生成时间：{formatDateTime(leaderboard.generated_at)}</span>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-200">
                历史快照
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[840px] w-full table-fixed border-collapse text-sm">
              <colgroup>
                <col className="w-20" />
                <col className="w-24" />
                <col className="w-56" />
                <col className="w-28" />
                <col className="w-32" />
                {problemHeaders.map((problem) => (
                  <col key={problem.problemId} />
                ))}
              </colgroup>
              <thead>
                <tr className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-muted)]">
                  <th className="px-4 py-3 text-left">Avatar</th>
                  <th className="px-4 py-3 text-left">Rank</th>
                  <th className="px-4 py-3 text-left">Who</th>
                  <th className="px-4 py-3 text-right">Solved</th>
                  <th className="px-4 py-3 text-right">Penalty</th>
                  {problemHeaders.map((problem) => (
                    <th key={problem.problemId} className="border-l border-[color:var(--theme-panel-border)] px-3 py-3 text-center">
                      <div title={`${problem.title} / ${problem.slug}`}>{problem.label}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {leaderboard.items.map((entry) => (
                  <tr key={entry.user_id} className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] hover:bg-[color:var(--theme-home-secondary-bg)]">
                    <td className="px-4 py-4">
                      <AvatarBadge avatarKey={entry.avatar_key} username={entry.username} size={40} className="rounded-2xl" />
                    </td>
                    <td className="px-4 py-4 font-semibold text-[color:var(--theme-accent-soft)]">#{entry.rank}</td>
                    <td className="px-4 py-4">
                      <div className="font-semibold text-[color:var(--theme-title)]">{entry.username}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-muted)]">UID {entry.user_id}</div>
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-[color:var(--theme-title)]">{entry.solved_count}</td>
                    <td className="px-4 py-4 text-right font-semibold text-[color:var(--theme-title)]">{entry.penalty_minutes}</td>
                    {entry.problems.map((problem) => (
                      <td key={problem.problem_id} className="border-l border-[color:var(--theme-panel-border)] px-3 py-4 align-middle">
                        {renderProblemCell(problem)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
