import { useEffect, useState } from "react";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchLeaderboard } from "../services/leaderboard";
import { formatDateTime, formatPercent } from "../utils/format";

export function LeaderboardPage() {
  const [leaderboard, setLeaderboard] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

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

  return (
    <div>
      <PageHeader
        eyebrow="Leaderboard"
        title="排行榜"
        description="当前榜单按通过题目数优先排序，并补充 AC 提交数、通过率与首次 AC 时间，已经更接近正式 OJ 的观感。"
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
            <span>排名</span>
            <span>生成时间：{formatDateTime(leaderboard.generated_at)}</span>
          </div>

          <div className="overflow-x-auto">
            <div className="min-w-[980px]">
              <div className="mb-3 grid grid-cols-[0.5fr_1.4fr_0.9fr_0.9fr_0.9fr_1.1fr_1.1fr] gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">
                <span>排名</span>
                <span>用户</span>
                <span>过题数</span>
                <span>AC 提交</span>
                <span>通过率</span>
                <span>首次 AC</span>
                <span>最近提交</span>
              </div>

              <div className="grid gap-3">
                {leaderboard.items.map((entry) => (
                  <div
                    key={entry.user_id}
                    className="grid grid-cols-[0.5fr_1.4fr_0.9fr_0.9fr_0.9fr_1.1fr_1.1fr] items-center gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-5 py-4"
                  >
                    <div className="text-xl font-semibold text-[color:var(--theme-accent-soft)]">#{entry.rank}</div>
                    <div>
                      <div className="text-sm font-semibold text-[color:var(--theme-title)]">{entry.username}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">User ID: {entry.user_id}</div>
                    </div>
                    <div className="text-sm text-[color:var(--theme-text)]">{entry.accepted_problem_count}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{entry.accepted_submission_count}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{formatPercent(entry.acceptance_rate)}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{formatDateTime(entry.first_accepted_at)}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{formatDateTime(entry.last_submission_at)}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
