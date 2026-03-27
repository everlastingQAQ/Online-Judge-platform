import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { AvatarBadge } from "../components/user/AvatarBadge";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchLeaderboard } from "../services/leaderboard";
import { formatDateTime, formatPercent } from "../utils/format";

const pageSize = 50;

export function LeaderboardPage() {
  const [leaderboard, setLeaderboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    async function loadLeaderboard() {
      try {
        const data = await fetchLeaderboard();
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
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [leaderboard?.generated_at]);

  const totalItems = leaderboard?.items?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = leaderboard?.items?.slice((safePage - 1) * pageSize, safePage * pageSize) ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Leaderboard"
        title="排行榜"
        description="当前榜单按过题数、通过率、近 30 日提交数依次排序，展示提交数、通过率和近 30 日提交数。"
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">排行榜加载中...</div>
      ) : error ? (
        <EmptyState title="排行榜加载失败" description={error} />
      ) : !leaderboard?.items?.length ? (
        <EmptyState title="排行榜暂无数据" description="当前还没有有效提交记录，先完成几次提交后再回来查看。" />
      ) : (
        <div className="panel overflow-hidden p-4">
          <div className="mb-3 flex items-center justify-between px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">
            <span>排名 · 第 {safePage} / {totalPages} 页</span>
            <span>生成时间：{formatDateTime(leaderboard.generated_at)}</span>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[860px]">
              <div className="mb-3 grid grid-cols-[72px_0.5fr_1.5fr_0.9fr_0.9fr_0.9fr_1fr] gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">
                <span>头像</span>
                <span>排名</span>
                <span>用户</span>
                <span>过题数</span>
                <span>提交数</span>
                <span>通过率</span>
                <span>近 30 日提交数</span>
              </div>

              <div className="grid gap-3">
                {paginatedItems.map((entry) => (
                  <div
                    key={entry.user_id}
                    className="grid grid-cols-[72px_0.5fr_1.5fr_0.9fr_0.9fr_0.9fr_1fr] items-center gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-5 py-4"
                  >
                    <div className="flex items-center">
                      <AvatarBadge avatarKey={entry.avatar_key} username={entry.username} size={44} className="rounded-2xl" />
                    </div>
                    <div className="text-xl font-semibold text-[color:var(--theme-accent-soft)]">#{entry.rank}</div>
                    <Link
                      to={`/users/${encodeURIComponent(entry.username)}`}
                      className="min-w-0 rounded-xl transition hover:text-[color:var(--theme-title)]"
                    >
                      <div className="text-sm font-semibold text-[color:var(--theme-title)]">{entry.username}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">User ID: {entry.user_id}</div>
                    </Link>
                    <div className="text-sm text-[color:var(--theme-text)]">{entry.accepted_problem_count}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{entry.total_submission_count}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{formatPercent(entry.acceptance_rate)}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{entry.recent_30d_submission_count}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <Pagination
            className="mt-4 border-t border-[color:var(--theme-panel-border)] px-4 pt-4"
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={setCurrentPage}
          />
        </div>
      )}
    </div>
  );
}
