import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { useAuth } from "../hooks/useAuth";
import { fetchContestDetail, registerContest, unregisterContest } from "../services/contests";
import { buildContestProblemPath, getContestProblemLabel } from "../utils/contestProblems";

export function ContestDetailPage() {
  const problemPageSize = 50;
  const { id } = useParams();
  const { user } = useAuth();
  const { showFeedback } = useActionFeedback();
  const [contest, setContest] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);
  const [isUnregistering, setIsUnregistering] = useState(false);
  const [problemPage, setProblemPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    async function loadContest() {
      try {
        const detail = await fetchContestDetail(id);
        if (!cancelled) {
          setContest(detail);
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

    loadContest();
    return () => {
      cancelled = true;
    };
  }, [id, user]);

  const solvedProblemIds = useMemo(() => new Set(contest?.my_solved_problem_ids ?? []), [contest]);
  const contestStatusLabel = useMemo(() => {
    if (!contest) {
      return "";
    }
    const now = Date.now();
    const start = new Date(contest.start_time).getTime();
    const end = new Date(contest.end_time).getTime();
    if (now < start) {
      return "比赛未开始";
    }
    if (now <= end) {
      return "比赛进行中";
    }
    return "比赛已结束";
  }, [contest]);
  const isActiveContest = useMemo(() => {
    if (!contest) {
      return false;
    }
    const now = Date.now();
    return now >= new Date(contest.start_time).getTime() && now <= new Date(contest.end_time).getTime();
  }, [contest]);
  const isBeforeContestStart = useMemo(() => {
    if (!contest) {
      return false;
    }
    return Date.now() < new Date(contest.start_time).getTime();
  }, [contest]);
  const canAccessContestContent = !isBeforeContestStart && (!isActiveContest || contest?.is_registered);
  const canRegisterNow = Boolean(user) && !contest?.is_registered && (isBeforeContestStart || isActiveContest);
  const canUnregisterNow = Boolean(user) && contest?.is_registered && isBeforeContestStart;
  const visibleProblems = useMemo(() => {
    if (!contest?.problems?.length) {
      return [];
    }
    const start = (problemPage - 1) * problemPageSize;
    return contest.problems.slice(start, start + problemPageSize);
  }, [contest, problemPage]);
  const totalProblemPages = Math.max(1, Math.ceil((contest?.problems?.length ?? 0) / problemPageSize));

  useEffect(() => {
    setProblemPage(1);
  }, [contest?.id]);

  async function handleRegister() {
    setError("");
    setMessage("");
    setIsRegistering(true);
    try {
      await registerContest(id);
      const refreshed = await fetchContestDetail(id);
      setContest(refreshed);
      showFeedback("报名成功，现在可以参加比赛。", { tone: "success" });
    } catch (registerError) {
      setError(registerError.message);
      showFeedback(registerError.message, { tone: "error", duration: 2200 });
    } finally {
      setIsRegistering(false);
    }
  }

  async function handleUnregister() {
    setError("");
    setMessage("");
    setIsUnregistering(true);
    try {
      await unregisterContest(id);
      const refreshed = await fetchContestDetail(id);
      setContest(refreshed);
      setMessage("已取消报名。");
      showFeedback("已取消报名。", { tone: "success" });
    } catch (submitError) {
      setError(submitError.message);
      showFeedback(submitError.message, { tone: "error", duration: 2200 });
    } finally {
      setIsUnregistering(false);
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">比赛详情加载中...</div>;
  }

  if (error) {
    return <EmptyState title="比赛详情加载失败" description={error} action={<Link className="ghost-button" to="/contests">返回比赛列表</Link>} />;
  }

  if (!contest) {
    return <EmptyState title="未找到比赛" description="该比赛不存在或当前未发布。" />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="mb-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">{`Contest #${contest.id}`}</div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="section-title">{contest.title}</h1>
              <span className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-3 py-1 text-sm text-[color:var(--theme-text)]">
                {contestStatusLabel}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link className="ghost-button" to={`/contests/${contest.id}/leaderboard`}>
              查看榜单
            </Link>
            <Link className="ghost-button" to={`/contests/${contest.id}/participants`}>
              报名名单
            </Link>
            <Link className="ghost-button" to={`/contests/${contest.id}/submissions`}>
              提交记录
            </Link>
            <div className="nav-divider h-8" aria-hidden="true" />
            <Link className="ghost-button" to="/contests">
              返回列表
            </Link>
          </div>
        </div>

        {canRegisterNow ? (
          <div className="mb-6 mt-3 flex justify-center">
            <button className="primary-button min-w-[180px]" disabled={isRegistering} onClick={handleRegister} type="button">
              {isRegistering ? "报名中..." : "报名比赛"}
            </button>
          </div>
        ) : null}

        {message ? <div className="mb-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
        {error ? <div className="mb-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{error}</div> : null}
        {contest.is_registered ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">
            <span>你已报名当前比赛。</span>
            {canUnregisterNow ? (
              <button className="ghost-button" disabled={isUnregistering} onClick={handleUnregister} type="button">
                {isUnregistering ? "取消中..." : "取消报名"}
              </button>
            ) : null}
          </div>
        ) : null}

        {canAccessContestContent ? (
          <div className="mt-6">
          <div className="mb-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Problems</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛题目</h2>
            </div>
          </div>

          {contest.problems.length === 0 ? (
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
              当前比赛还没有关联题目。
            </div>
          ) : (
            <>
            <div className="contest-problem-grid">
              {visibleProblems.map((problem, visibleIndex) => {
                const index = (problemPage - 1) * problemPageSize + visibleIndex;
                const solved = solvedProblemIds.has(problem.id);
                return (
                  <Link
                    key={problem.id}
                    to={buildContestProblemPath(contest.id, getContestProblemLabel(index))}
                    className={`contest-problem-link ${solved ? "contest-problem-link-solved" : ""}`}
                  >
                    <div className="contest-problem-letter">{getContestProblemLabel(index)}</div>
                    <div className="min-w-0">
                      <div className="truncate text-base font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      {solved ? (
                        <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-200">已通过</span>
                      ) : null}
                      <span className="rounded-full border border-[color:var(--theme-panel-border)] px-3 py-1 text-xs text-[color:var(--theme-text)]">
                        {problem.difficulty}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
            <Pagination className="mt-5" currentPage={problemPage} totalPages={totalProblemPages} onPageChange={setProblemPage} />
            </>
          )}
        </div>
        ) : null}

        {contest.announcements?.length ? (
          <div className="mt-6">
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">Announcements</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛公告</h2>
            </div>
            <div className="grid gap-3">
              {contest.announcements.map((announcement) => (
                <div key={announcement.id} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-base font-semibold text-[color:var(--theme-title)]">{announcement.title}</div>
                    <div className="text-xs text-[color:var(--theme-text-muted)]">{formatDateTime(announcement.updated_at || announcement.created_at)}</div>
                  </div>
                  <div className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[color:var(--theme-text)]">{announcement.content}</div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
