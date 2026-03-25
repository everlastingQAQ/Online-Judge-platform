import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";

import { SubmissionRow } from "../components/submission/SubmissionRow";
import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { fetchContestDetail, fetchMyContestSubmissions, registerContest, unregisterContest } from "../services/contests";
import { formatContestStatus, formatDateTime } from "../utils/format";
import { buildContestProblemPath, getContestProblemLabel } from "../utils/contestProblems";

export function ContestDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { showFeedback } = useActionFeedback();
  const [searchParams, setSearchParams] = useSearchParams();
  const [contest, setContest] = useState(null);
  const [mySubmissions, setMySubmissions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isRegistering, setIsRegistering] = useState(false);
  const [isUnregistering, setIsUnregistering] = useState(false);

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
  const isBeforeContestStart = useMemo(() => {
    if (!contest) {
      return false;
    }
    return Date.now() < new Date(contest.start_time).getTime();
  }, [contest]);
  const canAccessContestContent = !isBeforeContestStart && (!isActiveContest || contest?.is_registered);
  const canRegisterNow = Boolean(user) && !contest?.is_registered && (isBeforeContestStart || isActiveContest);
  const canUnregisterNow = Boolean(user) && contest?.is_registered && isBeforeContestStart;
  const allowedTabs = isBeforeContestStart
    ? [
        { key: "status", label: "比赛状态" },
        { key: "participants", label: "报名名单" },
      ]
    : [
        { key: "submissions", label: "提交记录" },
        { key: "participants", label: "报名名单" },
      ];
  const defaultTab = isBeforeContestStart ? "status" : "submissions";
  const rawTab = searchParams.get("tab");
  const activeTab = allowedTabs.some((tab) => tab.key === rawTab) ? rawTab : defaultTab;

  function switchTab(nextTab) {
    const next = new URLSearchParams(searchParams);
    if (nextTab === defaultTab) {
      next.delete("tab");
    } else {
      next.set("tab", nextTab);
    }
    setSearchParams(next);
  }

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
      setMySubmissions([]);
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
        <PageHeader
          eyebrow={`Contest #${contest.id}`}
          title={contest.title}
          description={`状态：${formatContestStatus(contest.start_time, contest.end_time)} · 开始：${formatDateTime(contest.start_time)} · 结束：${formatDateTime(contest.end_time)}${contest.freeze_time ? ` · 封榜：${formatDateTime(contest.freeze_time)}` : ""}`}
          actions={
            <div className="flex gap-3">
              {canRegisterNow ? (
                <button className="ghost-button" disabled={isRegistering} onClick={handleRegister} type="button">
                  {isRegistering ? "报名中..." : "报名比赛"}
                </button>
              ) : null}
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
        {!user ? (
          <div className="mb-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
            登录后可以报名比赛。
          </div>
        ) : contest.is_registered ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">
            <span>你已报名当前比赛。</span>
            {canUnregisterNow ? (
              <button className="ghost-button" disabled={isUnregistering} onClick={handleUnregister} type="button">
                {isUnregistering ? "取消中..." : "取消报名"}
              </button>
            ) : null}
          </div>
        ) : canRegisterNow ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/20 bg-sky-500/10 px-4 py-3 text-sm text-sky-800 dark:text-sky-100">
            <span>{isActiveContest ? "比赛进行中，报名后即可查看题目并提交代码。" : "比赛尚未开始，现在可以先报名。"} </span>
            <button className="ghost-button" disabled={isRegistering} onClick={handleRegister} type="button">
              {isRegistering ? "报名中..." : "立即报名"}
            </button>
          </div>
        ) : null}

        <div className="rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-6 text-sm leading-7 text-[color:var(--theme-text)]">
          <p className="whitespace-pre-wrap">{contest.description}</p>
        </div>

        {contest.announcements?.length ? (
          <div className="mt-6">
            <div className="mb-4">
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Announcements</div>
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

        <div className="mt-6">
          <div className="mb-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Problems</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛题目</h2>
            </div>
          </div>

          {isBeforeContestStart ? (
            <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-6 text-sm text-amber-700 dark:text-amber-100">
              比赛尚未开始，当前不开放比赛题目。开始后再进入比赛查看。
            </div>
          ) : !canAccessContestContent ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-6 text-sm text-amber-700 dark:text-amber-100">
              <span>比赛进行中，报名后才能查看题目列表并进入比赛内提交。</span>
              {canRegisterNow ? (
                <button className="ghost-button" disabled={isRegistering} onClick={handleRegister} type="button">
                  {isRegistering ? "报名中..." : "立即报名"}
                </button>
              ) : null}
            </div>
          ) : contest.problems.length === 0 ? (
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
              当前比赛还没有关联题目。
            </div>
          ) : (
            <div className="contest-problem-grid">
              {contest.problems.map((problem, index) => {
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
          )}
        </div>

        <div className="contest-subnav mt-6">
          {allowedTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={`contest-subnav-tab ${activeTab === tab.key ? "contest-subnav-tab-active" : ""}`}
              onClick={() => {
                switchTab(tab.key);
                showFeedback(`已切换到比赛${tab.label}。`, { tone: "info" });
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {activeTab === "status" ? (
        <section className="panel p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Contest Status</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛状态</h2>
            </div>
            <div className="text-sm text-[color:var(--theme-text-muted)]">比赛尚未开始</div>
          </div>
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto]">
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-5 py-5">
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">报名人数</div>
              <div className="mt-3 text-3xl font-semibold text-[color:var(--theme-title)]">{contest.participant_count}</div>
            </div>
            <div className="flex items-center">
              {user ? (
                contest.is_registered ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-700 dark:text-emerald-200">已报名</span>
                    {canUnregisterNow ? (
                      <button className="ghost-button" disabled={isUnregistering} onClick={handleUnregister} type="button">
                        {isUnregistering ? "取消中..." : "取消报名"}
                      </button>
                    ) : null}
                  </div>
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
          </div>
        </section>
      ) : null}

      {activeTab === "submissions" ? (
        <section className="panel p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Contest Submissions</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛提交记录</h2>
            </div>
            <Link className="ghost-button" to={`/submissions?scope=mine&contest_id=${contest.id}`}>
              打开完整列表
            </Link>
          </div>

          {!user ? (
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
              登录后可查看比赛内提交记录。
            </div>
          ) : !contest.is_registered && isActiveContest ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/20 bg-amber-500/10 px-4 py-6 text-sm text-amber-700 dark:text-amber-100">
              <span>报名后才能查看比赛内我的提交。</span>
              {canRegisterNow ? (
                <button className="ghost-button" disabled={isRegistering} onClick={handleRegister} type="button">
                  {isRegistering ? "报名中..." : "立即报名"}
                </button>
              ) : null}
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

      {activeTab === "participants" ? (
        <section className="panel p-6">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-accent-soft)]">Participants</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">
                报名名单
              </h2>
            </div>
            <div className="text-sm text-[color:var(--theme-text-muted)]">已报名 {contest.participant_count} 人</div>
          </div>

          {isBeforeContestStart ? (
            contest.participants?.length ? (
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
            )
          ) : (
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-6">
              <div className="text-sm font-semibold text-[color:var(--theme-title)]">比赛开始后，报名名单不再直接展开显示。</div>
              <div className="mt-2 text-sm leading-6 text-[color:var(--theme-text-muted)]">
                这里保留一个跳转入口，避免比赛页内容过长，同时和比赛中的题目 / 提交记录分开。
              </div>
              <div className="mt-4">
                <Link className="ghost-button" to={`/contests/${contest.id}/leaderboard`}>
                  前往比赛榜单
                </Link>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
