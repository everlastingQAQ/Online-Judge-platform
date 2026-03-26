import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchContests } from "../services/contests";
import { formatContestStatus, formatDateTime } from "../utils/format";

export function ContestsPage() {
  const pageSize = 50;
  const [contests, setContests] = useState([]);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadContests() {
      try {
        const data = await fetchContests();
        if (!cancelled) {
          setContests(data);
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

    loadContests();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(contests.length / pageSize));
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [contests.length, page, pageSize]);

  const totalPages = Math.max(1, Math.ceil(contests.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedContests = contests.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div>
      <PageHeader
        eyebrow="Contests"
        title="比赛列表"
        description="比赛由我们自己的 OJ 管理，DOMjudge 只作为后端判题引擎。这里展示本地比赛元数据和题目编排。"
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">比赛列表加载中...</div>
      ) : error ? (
        <EmptyState title="比赛列表加载失败" description={error} />
      ) : contests.length === 0 ? (
        <EmptyState title="还没有比赛" description="请先在管理台创建第一场比赛。" />
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-5 xl:grid-cols-2">
            {paginatedContests.map((contest) => (
              <Link
                key={contest.id}
                to={`/contests/${contest.id}`}
                className="panel block p-6 transition hover:-translate-y-1 hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs uppercase tracking-[0.24em] text-[color:var(--theme-text-muted)]">Contest #{contest.id}</div>
                    <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">{contest.title}</h2>
                  </div>
                  <div className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-3 py-1 text-xs text-[color:var(--theme-text)]">
                    {formatContestStatus(contest.start_time, contest.end_time)}
                  </div>
                </div>

                <p className="mt-4 line-clamp-3 text-sm leading-6 text-[color:var(--theme-text)]">{contest.description}</p>

                <div className="mt-6 grid gap-3 text-sm text-[color:var(--theme-text-muted)] sm:grid-cols-3">
                  <div>开始：{formatDateTime(contest.start_time)}</div>
                  <div>结束：{formatDateTime(contest.end_time)}</div>
                  <div>题目数：{contest.problem_count}</div>
                </div>
              </Link>
            ))}
          </div>

          {totalPages > 1 ? (
            <div className="panel px-5 py-4">
              <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} />
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
