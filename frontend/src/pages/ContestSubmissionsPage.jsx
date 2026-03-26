import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { SubmissionRow } from "../components/submission/SubmissionRow";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { fetchContestDetail, fetchMyContestSubmissions } from "../services/contests";

export function ContestSubmissionsPage() {
  const pageSize = 50;
  const { id } = useParams();
  const { user } = useAuth();
  const [contest, setContest] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      try {
        const detail = await fetchContestDetail(id);
        const myItems = user ? await fetchMyContestSubmissions(id).catch(() => []) : [];
        if (!cancelled) {
          setContest(detail);
          setSubmissions(myItems);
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

    loadData();
    return () => {
      cancelled = true;
    };
  }, [id, user]);

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">比赛提交记录加载中...</div>;
  }

  if (error) {
    return <EmptyState title="比赛提交记录加载失败" description={error} action={<Link className="ghost-button" to={`/contests/${id}`}>返回比赛</Link>} />;
  }

  if (!contest) {
    return <EmptyState title="未找到比赛" description="该比赛不存在或当前未发布。" />;
  }

  const isActiveContest = Date.now() >= new Date(contest.start_time).getTime() && Date.now() <= new Date(contest.end_time).getTime();
  const canOpenFullList = Boolean(user) && contest.is_registered && isActiveContest;
  const totalPages = Math.max(1, Math.ceil(submissions.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedSubmissions = submissions.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow={`Contest #${contest.id}`}
          title={`${contest.title} · 比赛提交记录`}
          actions={
            <div className="flex gap-3">
              {canOpenFullList ? (
                <Link className="ghost-button" to={`/submissions?scope=mine&contest_id=${contest.id}`}>
                  打开完整列表
                </Link>
              ) : null}
              <Link className="ghost-button" to={`/contests/${contest.id}`}>
                返回比赛
              </Link>
            </div>
          }
        />
      </section>

      <section className="panel p-6">
        {!user ? (
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
            登录后可查看比赛内提交记录。
          </div>
        ) : !contest.is_registered && isActiveContest ? (
          <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-6 text-sm text-amber-700 dark:text-amber-100">
            报名后才能查看比赛内我的提交。
          </div>
        ) : paginatedSubmissions.length === 0 ? (
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
            当前比赛还没有你的提交记录。
          </div>
        ) : (
          <div className="grid gap-4">
            <div className="grid overflow-hidden rounded-2xl border border-[color:var(--theme-panel-border)]">
              <div className="grid grid-cols-[110px_minmax(220px,1.4fr)_150px_130px_110px_110px_170px] border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">
                <span>#</span>
                <span>Problem</span>
                <span>Lang</span>
                <span>Verdict</span>
                <span>Time</span>
                <span>Memory</span>
                <span>Sent</span>
              </div>
              {paginatedSubmissions.map((submission) => (
                <SubmissionRow key={submission.id} submission={submission} />
              ))}
            </div>
            {totalPages > 1 ? <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} /> : null}
          </div>
        )}
      </section>
    </div>
  );
}
