import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { AvatarBadge } from "../components/user/AvatarBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchContestLeaderboard } from "../services/contests";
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
        <div className="text-sm font-semibold text-emerald-700 dark:text-emerald-200">
          +{problem.wrong_submission_count > 0 ? problem.wrong_submission_count : ""}
        </div>
        <div className="text-[11px] text-emerald-600 dark:text-emerald-400/80">{problem.penalty_minutes ?? 0}</div>
      </div>
    );
  }

  if (problem.status === "FROZEN") {
    return <div className="text-center text-sm font-semibold text-fuchsia-700 dark:text-fuchsia-200">?</div>;
  }

  if (problem.status === "ATTEMPTED") {
    return <div className="text-center text-sm font-semibold text-rose-700 dark:text-rose-200">-{problem.submission_count}</div>;
  }

  return <div className="text-center text-sm text-[color:var(--theme-text-muted)]">.</div>;
}

export function ContestLeaderboardPage() {
  const pageSize = 50;
  const { id } = useParams();
  const [leaderboard, setLeaderboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    async function loadLeaderboard() {
      try {
        const data = await fetchContestLeaderboard(id);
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

    loadLeaderboard();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const problemHeaders = useMemo(
    () => buildProblemLetters(leaderboard?.items?.[0]?.problems ?? []),
    [leaderboard],
  );
  const totalPages = Math.max(1, Math.ceil((leaderboard?.items?.length ?? 0) / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedItems = leaderboard?.items?.slice((safePage - 1) * pageSize, safePage * pageSize) ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Contest Leaderboard"
        title={leaderboard?.contest_title ?? "比赛排行榜"}
        description="榜单按解题数优先、罚时次之排序。封榜后将隐藏封榜阶段的真实结果，直到管理员揭榜。"
        actions={
          <Link className="ghost-button" to={`/contests/${id}`}>
            返回比赛
          </Link>
        }
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">比赛排行榜加载中...</div>
      ) : error ? (
        <EmptyState title="比赛排行榜加载失败" description={error} />
      ) : !paginatedItems.length ? (
        <EmptyState title="比赛还没有有效提交" description="先完成几次比赛内提交，再回来查看排名。" />
      ) : (
        <div className="grid gap-4">
        <div className="panel overflow-hidden p-0">
          <div className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-6 py-4 text-sm text-[color:var(--theme-text)]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>生成时间：{formatDateTime(leaderboard.generated_at)}</span>
              {leaderboard.is_frozen ? (
                <span className="rounded-full border border-fuchsia-400/20 bg-fuchsia-500/10 px-3 py-1 text-xs text-fuchsia-700 dark:text-fuchsia-100">
                  当前榜单已封榜
                </span>
              ) : leaderboard.is_scoreboard_released ? (
                <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-200">
                  榜单已揭榜
                </span>
              ) : null}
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
                <tr className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">
                  <th className="px-4 py-3 text-left">Avatar</th>
                  <th className="px-4 py-3 text-left">Rank</th>
                  <th className="px-4 py-3 text-left">Who</th>
                  <th className="px-4 py-3 text-right">Solved</th>
                  <th className="px-4 py-3 text-right">Penalty</th>
                  {problemHeaders.map((problem) => (
                    <th key={problem.problemId} className="border-l border-[color:var(--theme-panel-border)] px-3 py-3 text-center">
                      <div title={problem.title}>{problem.label}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedItems.map((entry) => (
                  <tr key={entry.user_id} className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] hover:bg-[color:var(--theme-hover-bg)]">
                    <td className="px-4 py-4">
                      <AvatarBadge avatarKey={entry.avatar_key} username={entry.username} size={40} className="rounded-2xl" />
                    </td>
                    <td className="px-4 py-4 font-semibold text-[color:var(--theme-accent-soft)]">#{entry.rank}</td>
                    <td className="px-4 py-4">
                      <div className="font-semibold text-[color:var(--theme-title)]">{entry.username}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">UID {entry.user_id}</div>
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
        {totalPages > 1 ? <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} /> : null}
        </div>
      )}
    </div>
  );
}
