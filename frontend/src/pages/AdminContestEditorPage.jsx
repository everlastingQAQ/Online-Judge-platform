import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchAdminProblems } from "../services/admin";
import {
  createAdminContest,
  createAdminContestAnnouncement,
  deleteAdminContestAnnouncement,
  exportAdminContestParticipants,
  exportAdminContestScoreboardSnapshot,
  fetchAdminContestLeaderboard,
  fetchAdminContestDetail,
  releaseAdminContestScoreboard,
  relockAdminContestScoreboard,
  updateAdminContestAnnouncement,
  updateAdminContest,
} from "../services/contests";
import { formatDateTime } from "../utils/format";

const emptyForm = {
  title: "",
  slug: "",
  description: "",
  start_time: "",
  end_time: "",
  freeze_time: "",
  scoreboard_released_at: "",
  is_published: false,
};
const emptyAnnouncementForm = {
  title: "",
  content: "",
  is_published: false,
};
const problemPageSize = 50;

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

function toLocalDateTimeInput(value) {
  if (!value) {
    return "";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function toIsoValue(value) {
  if (!value) {
    return null;
  }
  return new Date(value).toISOString();
}

function triggerBlobDownload(blob, filename) {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

function validateContestForm(form, selectedProblemIds) {
  if (!form.title.trim()) {
    return "比赛标题不能为空。";
  }
  if (!form.slug.trim()) {
    return "Slug 不能为空。";
  }
  if (!/^[a-z0-9-]+$/i.test(form.slug.trim())) {
    return "Slug 仅支持字母、数字和连字符。";
  }
  if (!form.description.trim()) {
    return "比赛描述不能为空。";
  }
  if (!form.start_time || !form.end_time) {
    return "开始时间和结束时间不能为空。";
  }
  if (new Date(form.end_time).getTime() <= new Date(form.start_time).getTime()) {
    return "结束时间必须晚于开始时间。";
  }
  if (
    form.freeze_time &&
    (
      new Date(form.freeze_time).getTime() <= new Date(form.start_time).getTime()
      || new Date(form.freeze_time).getTime() >= new Date(form.end_time).getTime()
    )
  ) {
    return "封榜时间必须介于开始时间和结束时间之间。";
  }
  if (selectedProblemIds.length === 0) {
    return "至少选择一道比赛题目。";
  }
  return "";
}

export function AdminContestEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isCreateMode = id === "new" || !id;
  const [contestId, setContestId] = useState(isCreateMode ? null : Number(id));
  const [form, setForm] = useState(emptyForm);
  const [allProblems, setAllProblems] = useState([]);
  const [selectedProblemIds, setSelectedProblemIds] = useState([]);
  const [problemQuery, setProblemQuery] = useState("");
  const [problemPage, setProblemPage] = useState(1);
  const [participants, setParticipants] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [scoreboardSnapshots, setScoreboardSnapshots] = useState([]);
  const [leaderboard, setLeaderboard] = useState(null);
  const [isLeaderboardLoading, setIsLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState("");
  const [announcementForm, setAnnouncementForm] = useState(emptyAnnouncementForm);
  const [editingAnnouncementId, setEditingAnnouncementId] = useState(null);
  const [announcementSavingId, setAnnouncementSavingId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function refreshLeaderboard(targetContestId = contestId) {
    if (!targetContestId) {
      setLeaderboard(null);
      setLeaderboardError("");
      return;
    }

    setIsLeaderboardLoading(true);
    try {
      const data = await fetchAdminContestLeaderboard(targetContestId);
      setLeaderboard(data);
      setLeaderboardError("");
    } catch (loadError) {
      setLeaderboard(null);
      setLeaderboardError(loadError.message);
    } finally {
      setIsLeaderboardLoading(false);
    }
  }

  function hydrateContestDetail(contest) {
    setContestId(contest.id);
    setForm({
      title: contest.title,
      slug: contest.slug,
      description: contest.description,
      start_time: toLocalDateTimeInput(contest.start_time),
      end_time: toLocalDateTimeInput(contest.end_time),
      freeze_time: toLocalDateTimeInput(contest.freeze_time),
      scoreboard_released_at: toLocalDateTimeInput(contest.scoreboard_released_at),
      is_published: contest.is_published,
    });
    setSelectedProblemIds(contest.problems.map((item) => item.problem.id));
    setParticipants(contest.participants ?? []);
    setAnnouncements(contest.announcements ?? []);
    setScoreboardSnapshots(contest.scoreboard_snapshots ?? []);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      try {
        const [problems, contest] = await Promise.all([
          fetchAdminProblems(),
          isCreateMode ? Promise.resolve(null) : fetchAdminContestDetail(id),
        ]);

        if (cancelled) {
          return;
        }

        setAllProblems(Array.isArray(problems) ? problems : []);
        if (contest) {
          hydrateContestDetail(contest);
        }
        setError("");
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

    loadPage();
    return () => {
      cancelled = true;
    };
  }, [id, isCreateMode]);

  useEffect(() => {
    if (!contestId) {
      setLeaderboard(null);
      setLeaderboardError("");
      setIsLeaderboardLoading(false);
      return;
    }

    let cancelled = false;

    async function loadLeaderboard() {
      setIsLeaderboardLoading(true);
      try {
        const data = await fetchAdminContestLeaderboard(contestId);
        if (!cancelled) {
          setLeaderboard(data);
          setLeaderboardError("");
        }
      } catch (loadError) {
        if (!cancelled) {
          setLeaderboard(null);
          setLeaderboardError(loadError.message);
        }
      } finally {
        if (!cancelled) {
          setIsLeaderboardLoading(false);
        }
      }
    }

    loadLeaderboard();
    return () => {
      cancelled = true;
    };
  }, [contestId]);

  const filteredProblems = useMemo(() => {
    const keyword = problemQuery.trim().toLowerCase();
    return keyword
      ? allProblems.filter((problem) => {
          const haystacks = [
            problem.title,
            problem.slug,
            problem.domjudge_problem_id,
            problem.public_id,
          ]
            .filter(Boolean)
            .map((value) => String(value).toLowerCase());
          return haystacks.some((value) => value.includes(keyword));
        })
      : allProblems;
  }, [allProblems, problemQuery]);
  const selectedProblems = useMemo(() => {
    const problemMap = new Map(allProblems.map((problem) => [problem.id, problem]));
    return selectedProblemIds.map((problemId) => problemMap.get(problemId)).filter(Boolean);
  }, [allProblems, selectedProblemIds]);
  const totalProblemPages = Math.max(1, Math.ceil(filteredProblems.length / problemPageSize));
  const pagedProblems = useMemo(() => {
    const startIndex = (problemPage - 1) * problemPageSize;
    return filteredProblems.slice(startIndex, startIndex + problemPageSize);
  }, [filteredProblems, problemPage]);
  const leaderboardProblemHeaders = useMemo(
    () => buildProblemLetters(leaderboard?.items?.[0]?.problems ?? []),
    [leaderboard],
  );

  useEffect(() => {
    setProblemPage(1);
  }, [problemQuery]);

  useEffect(() => {
    if (problemPage > totalProblemPages) {
      setProblemPage(totalProblemPages);
    }
  }, [problemPage, totalProblemPages]);

  function toggleProblem(problemId) {
    setSelectedProblemIds((current) => {
      if (current.includes(problemId)) {
        return current.filter((idValue) => idValue !== problemId);
      }
      return [...current, problemId];
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    const validationMessage = validateContestForm(form, selectedProblemIds);
    if (validationMessage) {
      setError(validationMessage);
      return;
    }

    const payload = {
      ...form,
      start_time: toIsoValue(form.start_time),
      end_time: toIsoValue(form.end_time),
      freeze_time: toIsoValue(form.freeze_time),
      scoreboard_released_at: toIsoValue(form.scoreboard_released_at),
      problem_ids: selectedProblemIds,
    };

    setIsSaving(true);
    try {
      if (contestId) {
        const updated = await updateAdminContest(contestId, payload);
        hydrateContestDetail(updated);
        await refreshLeaderboard(updated.id);
        setMessage("比赛已更新。");
      } else {
        const created = await createAdminContest(payload);
        setContestId(created.id);
        setMessage("比赛已创建。");
        navigate(`/admin/contests/${created.id}`, { replace: true });
      }
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">比赛编辑数据加载中...</div>;
  }

  if (error && !isCreateMode && !contestId) {
    return <EmptyState title="比赛详情加载失败" description={error} action={<Link className="ghost-button" to="/admin/contests">返回比赛管理</Link>} />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Admin"
          title={contestId ? `编辑比赛 #${contestId}` : "创建比赛"}
          description="比赛由本地系统管理。这里只维护元数据、起止时间、发布状态和题目顺序。"
          actions={
            <Link className="ghost-button" to="/admin/contests">
              返回列表
            </Link>
          }
        />

        <form className="grid gap-5" onSubmit={handleSubmit}>
          <div className="grid gap-5 md:grid-cols-2">
            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">比赛标题</span>
              <input className="input-field" value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">Slug</span>
              <input className="input-field" value={form.slug} onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))} />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">开始时间</span>
              <input
                className="input-field"
                type="datetime-local"
                value={form.start_time}
                onChange={(event) => setForm((current) => ({ ...current, start_time: event.target.value }))}
              />
            </label>

            <label className="grid gap-2">
              <span className="text-sm text-[color:var(--theme-text)]">结束时间</span>
              <input
                className="input-field"
                type="datetime-local"
                value={form.end_time}
                onChange={(event) => setForm((current) => ({ ...current, end_time: event.target.value }))}
              />
            </label>

            <label className="grid gap-2 md:col-span-2">
              <span className="text-sm text-[color:var(--theme-text)]">封榜时间（可选）</span>
              <input
                className="input-field"
                type="datetime-local"
                value={form.freeze_time}
                onChange={(event) => setForm((current) => ({ ...current, freeze_time: event.target.value }))}
              />
            </label>
          </div>

          <label className="grid gap-2">
            <span className="text-sm text-[color:var(--theme-text)]">比赛描述</span>
            <textarea className="input-field min-h-44 resize-y" value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} />
          </label>

          <label className="flex items-center gap-3 text-sm text-[color:var(--theme-text)]">
            <input checked={form.is_published} onChange={(event) => setForm((current) => ({ ...current, is_published: event.target.checked }))} type="checkbox" />
            发布比赛
          </label>

          {error ? <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{error}</div> : null}
          {message ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}

          <div className="flex flex-wrap gap-3">
            <button className="primary-button" disabled={isSaving} type="submit">
              {isSaving ? "保存中..." : contestId ? "保存比赛" : "创建比赛"}
            </button>
            {contestId && form.freeze_time ? (
              contestId && (
                <button
                  className="ghost-button"
                  onClick={async () => {
                    try {
                      const updated = form.scoreboard_released_at
                        ? await relockAdminContestScoreboard(contestId)
                        : await releaseAdminContestScoreboard(contestId);
                      hydrateContestDetail(updated);
                      await refreshLeaderboard(updated.id);
                      setMessage(updated.scoreboard_released_at ? "榜单已揭榜。" : "榜单已重新封榜。");
                      setError("");
                    } catch (submitError) {
                      setError(submitError.message);
                    }
                  }}
                  type="button"
                >
                  {form.scoreboard_released_at ? "重新封榜" : "立即揭榜"}
                </button>
              )
            ) : null}
            {contestId ? (
              <Link className="ghost-button" to={`/contests/${contestId}`}>
                预览比赛页
              </Link>
            ) : null}
          </div>
        </form>
      </section>

      <div className="grid gap-6">
        <div className="panel p-8">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Contest Problems</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">题目编排</h2>
              <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
                {contestId
                  ? "题目编排已拆到单独页面，避免比赛编辑页过长。"
                  : "创建比赛时仍在当前页完成首轮题目勾选；创建完成后会跳转到独立题目编排页。"}
              </p>
            </div>
            {contestId ? (
              <Link className="ghost-button" to={`/admin/contests/${contestId}/problems`}>
                打开题目编排
              </Link>
            ) : null}
          </div>

          {contestId ? (
            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">已选题目</div>
                <div className="mt-3 text-3xl font-semibold text-[color:var(--theme-title)]">{selectedProblemIds.length}</div>
              </div>
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 md:col-span-2">
                <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">当前顺序</div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedProblemIds.length ? selectedProblemIds.slice(0, 8).map((problemId, index) => {
                    const problem = allProblems.find((item) => item.id === problemId);
                    return (
                      <span key={problemId} className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-3 py-1 text-xs text-[color:var(--theme-text)]">
                        #{index + 1} {problem?.title ?? `题目 ${problemId}`}
                      </span>
                    );
                  }) : (
                    <span className="text-sm text-[color:var(--theme-muted)]">当前还没有编排题目。</span>
                  )}
                  {selectedProblemIds.length > 8 ? (
                    <span className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-3 py-1 text-xs text-[color:var(--theme-text)]">
                      还有 {selectedProblemIds.length - 8} 题
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-5 rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">已选题目</div>
                    <div className="mt-1 text-sm text-[color:var(--theme-text)]">按比赛顺序显示，方便先确认已加入的题目。</div>
                  </div>
                  <div className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-2 text-sm text-[color:var(--theme-text)]">
                    共 {selectedProblems.length} 题
                  </div>
                </div>
                {selectedProblems.length ? (
                  <div className="grid gap-3">
                    {selectedProblems.map((problem, index) => (
                      <div
                        key={`selected-${problem.id}`}
                        className="grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-4 rounded-2xl border border-sky-400/40 bg-sky-500/10 px-4 py-4"
                      >
                        <span className="inline-flex min-w-9 items-center justify-center rounded-full bg-[color:var(--theme-tab-active-bg)] px-3 py-1 text-xs font-semibold text-[color:var(--theme-tab-active-text)]">
                          #{index + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                          <div className="mt-1 flex flex-wrap gap-2 text-xs text-[color:var(--theme-muted)]">
                            <span>/{problem.slug}</span>
                            {problem.domjudge_problem_id ? <span>ID: {problem.domjudge_problem_id}</span> : null}
                          </div>
                        </div>
                        <div className="text-sm text-[color:var(--theme-text)]">{problem.difficulty}</div>
                        <button className="ghost-button whitespace-nowrap" type="button" onClick={() => toggleProblem(problem.id)}>
                          移除
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-muted)]">
                    当前还没有已选题目。
                  </div>
                )}
              </div>

              <div className="mb-5 grid gap-4">
                <label className="grid gap-2">
                  <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">搜索题目</span>
                  <input
                    className="input-field"
                    placeholder="按题目标题、Slug、公开编号搜索"
                    value={problemQuery}
                    onChange={(event) => setProblemQuery(event.target.value)}
                  />
                </label>
                <div className="flex flex-wrap gap-3 text-sm text-[color:var(--theme-text)]">
                  <div className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-2">
                    已选 {selectedProblemIds.length} 题
                  </div>
                  <div className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-2">
                    当前筛到 {filteredProblems.length} 题
                  </div>
                  <div className="rounded-full border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-2">
                    第 {problemPage} / {totalProblemPages} 页
                  </div>
                </div>
              </div>

              <div className="grid gap-3">
                {pagedProblems.map((problem) => {
                  const checked = selectedProblemIds.includes(problem.id);
                  const selectedIndex = checked ? selectedProblemIds.indexOf(problem.id) : -1;
                  return (
                    <label
                      key={problem.id}
                      className={`grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border px-4 py-4 transition ${
                        checked
                          ? "border-sky-400/40 bg-sky-500/10 shadow-[0_0_0_1px_rgba(56,189,248,0.08)]"
                          : "border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)]"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input checked={checked} onChange={() => toggleProblem(problem.id)} type="checkbox" />
                        {checked ? (
                          <span className="inline-flex min-w-9 items-center justify-center rounded-full bg-[color:var(--theme-tab-active-bg)] px-3 py-1 text-xs font-semibold text-[color:var(--theme-tab-active-text)]">
                            #{selectedIndex + 1}
                          </span>
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                        <div className="mt-1 flex flex-wrap gap-2 text-xs text-[color:var(--theme-muted)]">
                          <span>/{problem.slug}</span>
                          {problem.domjudge_problem_id ? <span>ID: {problem.domjudge_problem_id}</span> : null}
                        </div>
                      </div>
                      <div className="justify-self-end text-right">
                        <div className="text-sm text-[color:var(--theme-text)]">{problem.difficulty}</div>
                        <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">{checked ? "已加入比赛" : "未选中"}</div>
                      </div>
                    </label>
                  );
                })}
                {filteredProblems.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-muted)]">
                    没有匹配到题目。可以尝试搜索标题、Slug 或公开编号。
                  </div>
                ) : null}
              </div>

              {filteredProblems.length > 0 ? (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-[color:var(--theme-text-muted)]">
                    当前页显示 {(problemPage - 1) * problemPageSize + 1}
                    {" - "}
                    {Math.min(problemPage * problemPageSize, filteredProblems.length)}
                    {" / "}
                    {filteredProblems.length}
                  </div>
                  <div className="flex gap-3">
                    <button
                      className="ghost-button"
                      type="button"
                      disabled={problemPage <= 1}
                      onClick={() => setProblemPage((current) => Math.max(1, current - 1))}
                    >
                      上一页
                    </button>
                    <button
                      className="ghost-button"
                      type="button"
                      disabled={problemPage >= totalProblemPages}
                      onClick={() => setProblemPage((current) => Math.min(totalProblemPages, current + 1))}
                    >
                      下一页
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>

        {contestId ? (
          <div className="panel p-8">
            <div className="mb-5">
              <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Announcements</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">比赛公告</h2>
              <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
                公告会展示在比赛详情页。可以先保存草稿，再决定是否公开。
              </p>
            </div>

            <div className="grid gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] p-4">
              <label className="grid gap-2">
                <span className="text-sm text-[color:var(--theme-text)]">公告标题</span>
                <input
                  className="input-field"
                  value={announcementForm.title}
                  onChange={(event) => setAnnouncementForm((current) => ({ ...current, title: event.target.value }))}
                />
              </label>
              <label className="grid gap-2">
                <span className="text-sm text-[color:var(--theme-text)]">公告内容</span>
                <textarea
                  className="input-field min-h-28 resize-y"
                  value={announcementForm.content}
                  onChange={(event) => setAnnouncementForm((current) => ({ ...current, content: event.target.value }))}
                />
              </label>
              <label className="flex items-center gap-3 text-sm text-[color:var(--theme-text)]">
                <input
                  type="checkbox"
                  checked={announcementForm.is_published}
                  onChange={(event) => setAnnouncementForm((current) => ({ ...current, is_published: event.target.checked }))}
                />
                立即公开
              </label>
              <div>
                <button
                  className="ghost-button"
                  type="button"
                  disabled={announcementSavingId !== null}
                  onClick={async () => {
                    if (!announcementForm.title.trim() || !announcementForm.content.trim()) {
                      setError("公告标题和内容不能为空。");
                      return;
                    }
                    try {
                      const targetId = editingAnnouncementId ?? "new";
                      setAnnouncementSavingId(targetId);
                      if (editingAnnouncementId) {
                        const updated = await updateAdminContestAnnouncement(contestId, editingAnnouncementId, announcementForm);
                        setMessage(`已更新公告「${updated.title}」。`);
                      } else {
                        const created = await createAdminContestAnnouncement(contestId, announcementForm);
                        setMessage(`已创建公告「${created.title}」。`);
                      }
                      const refreshed = await fetchAdminContestDetail(contestId);
                      hydrateContestDetail(refreshed);
                      setAnnouncementForm(emptyAnnouncementForm);
                      setEditingAnnouncementId(null);
                      setError("");
                    } catch (submitError) {
                      setError(submitError.message);
                    } finally {
                      setAnnouncementSavingId(null);
                    }
                  }}
                >
                  {announcementSavingId !== null ? "保存中..." : editingAnnouncementId ? "保存公告" : "新增公告"}
                </button>
                {editingAnnouncementId ? (
                  <button
                    className="ghost-button ml-3"
                    type="button"
                    onClick={() => {
                      setAnnouncementForm(emptyAnnouncementForm);
                      setEditingAnnouncementId(null);
                      setError("");
                    }}
                  >
                    取消编辑
                  </button>
                ) : null}
              </div>
            </div>

            <div className="mt-5 grid gap-3">
              {announcements.length ? announcements.map((announcement) => (
                <div key={announcement.id} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="font-semibold text-[color:var(--theme-title)]">{announcement.title}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">
                        {announcement.is_published ? "已公开" : "草稿"} · {formatDateTime(announcement.updated_at || announcement.created_at)}
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <button
                        className="ghost-button"
                        type="button"
                        onClick={() => {
                          setEditingAnnouncementId(announcement.id);
                          setAnnouncementForm({
                            title: announcement.title,
                            content: announcement.content,
                            is_published: announcement.is_published,
                          });
                          setError("");
                        }}
                      >
                        编辑
                      </button>
                      <button
                        className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                        type="button"
                        disabled={announcementSavingId === announcement.id}
                        onClick={async () => {
                          const confirmed = window.confirm(`确认删除公告「${announcement.title}」吗？`);
                          if (!confirmed) {
                            return;
                          }
                          try {
                            setAnnouncementSavingId(announcement.id);
                            await deleteAdminContestAnnouncement(contestId, announcement.id);
                            const refreshed = await fetchAdminContestDetail(contestId);
                            hydrateContestDetail(refreshed);
                            if (editingAnnouncementId === announcement.id) {
                              setAnnouncementForm(emptyAnnouncementForm);
                              setEditingAnnouncementId(null);
                            }
                            setMessage(`公告「${announcement.title}」已删除。`);
                            setError("");
                          } catch (submitError) {
                            setError(submitError.message);
                          } finally {
                            setAnnouncementSavingId(null);
                          }
                        }}
                      >
                        删除
                      </button>
                    </div>
                  </div>
                  <div className="mt-3 whitespace-pre-wrap text-sm leading-6 text-[color:var(--theme-text)]">
                    {announcement.content}
                  </div>
                </div>
              )) : (
                <div className="rounded-2xl border border-dashed border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-muted)]">
                  当前还没有比赛公告。
                </div>
              )}
            </div>
          </div>
        ) : null}

        {contestId ? (
          <div className="panel p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Participants</div>
                <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">报名名单</h2>
                <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
                  当前比赛已报名 {participants.length} 人，可直接导出 JSON 归档。
                </p>
              </div>
              <button
                className="ghost-button"
                onClick={async () => {
                  try {
                    const blob = await exportAdminContestParticipants(contestId);
                    triggerBlobDownload(blob, `contest-${contestId}-participants.json`);
                    setError("");
                  } catch (submitError) {
                    setError(submitError.message);
                  }
                }}
                type="button"
              >
                导出报名名单
              </button>
            </div>

            <div className="mt-5 grid gap-3">
              {participants.length ? participants.map((participant) => (
                <div key={participant.user_id} className="flex items-center justify-between rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                  <span>{participant.username}</span>
                  <span className="text-[color:var(--theme-muted)]">{formatDateTime(participant.registered_at)}</span>
                </div>
              )) : (
                <div className="rounded-2xl border border-dashed border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-muted)]">
                  当前还没有报名用户。
                </div>
              )}
            </div>
          </div>
        ) : null}

        {contestId ? (
          <div className="panel p-8">
            <div className="mb-5 flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Leaderboard</div>
                <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">当前排行榜</h2>
                <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
                  这里直接预览当前比赛榜单。未发布的比赛也能在管理页查看，发布后可跳转到公开排行榜。
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <button className="ghost-button" onClick={() => refreshLeaderboard()} type="button">
                  刷新排行榜
                </button>
                {form.is_published ? (
                  <Link className="ghost-button" to={`/contests/${contestId}/leaderboard`}>
                    打开公开排行榜
                  </Link>
                ) : null}
              </div>
            </div>

            {isLeaderboardLoading ? (
              <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
                比赛排行榜加载中...
              </div>
            ) : leaderboardError ? (
              <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-6 text-sm text-rose-700 dark:text-rose-200">
                {leaderboardError}
              </div>
            ) : !leaderboard?.items?.length ? (
              <div className="rounded-2xl border border-dashed border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-muted)]">
                当前还没有比赛提交，排行榜暂时为空。
              </div>
            ) : (
              <div className="overflow-hidden rounded-3xl border border-[color:var(--theme-panel-border)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-5 py-4 text-sm text-[color:var(--theme-text)]">
                  <span>生成时间：{formatDateTime(leaderboard.generated_at)}</span>
                  <div className="flex flex-wrap gap-2">
                    {leaderboard.is_frozen ? (
                      <span className="rounded-full border border-fuchsia-400/20 bg-fuchsia-500/10 px-3 py-1 text-xs text-fuchsia-700 dark:text-fuchsia-100">
                        当前榜单已封榜
                      </span>
                    ) : null}
                    {leaderboard.is_scoreboard_released ? (
                      <span className="rounded-full border border-emerald-400/20 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-700 dark:text-emerald-200">
                        榜单已揭榜
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-[840px] w-full table-fixed border-collapse text-sm">
                    <colgroup>
                      <col className="w-24" />
                      <col className="w-56" />
                      <col className="w-28" />
                      <col className="w-32" />
                      {leaderboardProblemHeaders.map((problem) => (
                        <col key={problem.problemId} />
                      ))}
                    </colgroup>
                    <thead>
                      <tr className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">
                        <th className="px-4 py-3 text-left">Rank</th>
                        <th className="px-4 py-3 text-left">Who</th>
                        <th className="px-4 py-3 text-right">Solved</th>
                        <th className="px-4 py-3 text-right">Penalty</th>
                        {leaderboardProblemHeaders.map((problem) => (
                          <th key={problem.problemId} className="px-3 py-3 text-center">
                            <div title={problem.title}>{problem.label}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {leaderboard.items.map((entry) => (
                        <tr key={entry.user_id} className="border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] hover:bg-[color:var(--theme-hover-bg)]">
                          <td className="px-4 py-4 font-semibold text-[color:var(--theme-accent-soft)]">#{entry.rank}</td>
                          <td className="px-4 py-4">
                            <div className="font-semibold text-[color:var(--theme-title)]">{entry.username}</div>
                            <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">UID {entry.user_id}</div>
                          </td>
                          <td className="px-4 py-4 text-right font-semibold text-[color:var(--theme-title)]">{entry.solved_count}</td>
                          <td className="px-4 py-4 text-right font-semibold text-[color:var(--theme-title)]">{entry.penalty_minutes}</td>
                          {entry.problems.map((problem) => (
                            <td key={problem.problem_id} className="px-3 py-4 align-middle">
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
        ) : null}

        {contestId ? (
          <div className="panel p-8">
            <div className="mb-5">
              <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Snapshots</div>
              <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">历史榜单快照</h2>
              <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
                每次揭榜都会固化一份当时的完整榜单，可在这里下载归档。
              </p>
            </div>

            <div className="grid gap-3">
              {scoreboardSnapshots.length ? scoreboardSnapshots.map((snapshot) => (
                <div key={snapshot.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                  <div>
                    <div className="font-semibold text-[color:var(--theme-title)]">快照 #{snapshot.id}</div>
                    <div className="mt-1 text-xs text-[color:var(--theme-muted)]">
                      生成于 {formatDateTime(snapshot.generated_at || snapshot.created_at)}
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <Link className="ghost-button" to={`/admin/contests/${contestId}/snapshots/${snapshot.id}`}>
                      查看快照
                    </Link>
                    <button
                      className="ghost-button"
                      onClick={async () => {
                        try {
                          const blob = await exportAdminContestScoreboardSnapshot(contestId, snapshot.id);
                          triggerBlobDownload(blob, `contest-${contestId}-scoreboard-snapshot-${snapshot.id}.json`);
                          setError("");
                        } catch (submitError) {
                          setError(submitError.message);
                        }
                      }}
                      type="button"
                    >
                      导出快照
                    </button>
                  </div>
                </div>
              )) : (
                <div className="rounded-2xl border border-dashed border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4 text-sm text-[color:var(--theme-muted)]">
                  目前还没有揭榜快照。完成一次揭榜后这里会自动出现记录。
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
