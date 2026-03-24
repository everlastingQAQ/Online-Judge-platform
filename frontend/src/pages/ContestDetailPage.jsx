import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { SubmissionRow } from "../components/submission/SubmissionRow";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { fetchContestDetail, fetchMyContestSubmissions, registerContest } from "../services/contests";
import { formatContestStatus, formatDateTime } from "../utils/format";

export function ContestDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [contest, setContest] = useState(null);
  const [mySubmissions, setMySubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadContest() {
      try {
        const [detail, submissions] = await Promise.all([
          fetchContestDetail(id),
          user ? fetchMyContestSubmissions(id).catch(() => []) : Promise.resolve([]),
        ]);
        if (!cancelled) {
          setContest(detail);
          setMySubmissions(submissions);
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
  const isActiveContest = useMemo(() => {
    if (!contest) {
      return false;
    }
    const now = Date.now();
    return now >= new Date(contest.start_time).getTime() && now <= new Date(contest.end_time).getTime();
  }, [contest]);
  const canAccessContestContent = !isActiveContest || contest?.is_registered || user?.role === "admin";

  async function handleRegister() {
    setError("");
    setMessage("");
    setIsRegistering(true);
    try {
      await registerContest(id);
      const refreshed = await fetchContestDetail(id);
      const submissions = user ? await fetchMyContestSubmissions(id).catch(() => []) : [];
      setContest(refreshed);
      setMySubmissions(submissions);
      setMessage("报名成功，现在可以参加比赛并提交代码。");
    } catch (registerError) {
      setError(registerError.message);
    } finally {
      setIsRegistering(false);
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
        <PageHeader
          eyebrow={`Contest #${contest.id}`}
          title={contest.title}
          description={`状态：${formatContestStatus(contest.start_time, contest.end_time)} · 开始：${formatDateTime(contest.start_time)} · 结束：${formatDateTime(contest.end_time)}${contest.freeze_time ? ` · 封榜：${formatDateTime(contest.freeze_time)}` : ""}`}
          actions={
            <div className="flex gap-3">
              <Link className="ghost-button" to="/contests">
                返回列表
              </Link>
              <Link className="primary-button" to={`/contests/${contest.id}/leaderboard`}>
                查看榜单
              </Link>
            </div>
          }
        />

        {message ? <div className="mb-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
        {error ? <div className="mb-4 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{error}</div> : null}

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6 text-sm leading-7 text-[color:var(--theme-text)]">
            <p className="whitespace-pre-wrap">{contest.description}</p>
          </div>

          <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Contest</div>
                <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛题目</h2>
              </div>
              {user ? (
                contest.is_registered ? (
                  <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-200">已报名</span>
                ) : (
                  <button className="primary-button" disabled={isRegistering} onClick={handleRegister} type="button">
                    {isRegistering ? "报名中..." : "报名比赛"}
                  </button>
                )
              ) : (
                <Link className="ghost-button" to="/login">
                  登录后报名
                </Link>
              )}
            </div>

            <p className="mt-4 text-sm leading-6 text-[color:var(--theme-text)]">
              比赛题目由本地 OJ 管理。报名后，带比赛上下文的提交会进入比赛排行榜；已通过题目会在列表中标记。
            </p>

            {!canAccessContestContent ? (
              <div className="mt-5 rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-6 text-sm text-amber-700 dark:text-amber-100">
                比赛进行中，报名后才能查看题目列表并进入比赛内提交。
              </div>
            ) : contest.problems.length === 0 ? (
              <div className="mt-5 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">当前比赛还没有关联题目。</div>
            ) : (
              <div className="mt-5 grid gap-3">
                {contest.problems.map((problem, index) => {
                  const solved = solvedProblemIds.has(problem.id);
                  return (
                    <Link
                      key={problem.id}
                      to={`/problems/${problem.id}?contestId=${contest.id}`}
                      className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-5 py-4 transition hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)]"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <div className="text-xs uppercase tracking-[0.22em] text-[color:var(--theme-text-muted)]">#{index + 1}</div>
                          <div className="mt-2 text-sm font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                          <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">/{problem.slug}</div>
                        </div>
                        <div className="flex items-center gap-3">
                          {solved ? (
                            <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-200">已通过</span>
                          ) : null}
                          <div className="text-sm text-[color:var(--theme-text)]">{problem.difficulty}</div>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="panel p-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Participants</div>
            <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">报名名单</h2>
          </div>
          <div className="text-sm text-[color:var(--theme-text-muted)]">已报名 {contest.participant_count} 人</div>
        </div>

        {contest.participants?.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {contest.participants.map((participant) => (
              <div key={participant.user_id} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-4">
                <div className="text-sm font-semibold text-[color:var(--theme-title)]">{participant.username}</div>
                <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">UID {participant.user_id}</div>
                <div className="mt-3 text-xs text-[color:var(--theme-text-muted)]">报名时间：{formatDateTime(participant.registered_at)}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
            当前比赛还没有报名记录。
          </div>
        )}
      </section>

      {user ? (
        <section className="panel p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Contest Submissions</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛内我的提交</h2>
            </div>
            <Link className="ghost-button" to={`/submissions?scope=mine&contest_id=${contest.id}`}>
              打开完整列表
            </Link>
          </div>

          {!contest.is_registered && isActiveContest && user?.role !== "admin" ? (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-6 text-sm text-amber-700 dark:text-amber-100">
              报名后才能查看比赛内我的提交。
            </div>
          ) : mySubmissions.length === 0 ? (
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
              当前比赛还没有你的提交记录。
            </div>
          ) : (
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
              {mySubmissions.slice(0, 8).map((submission) => (
                <SubmissionRow key={submission.id} submission={submission} />
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
