import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import {
  createAdminContest,
  exportAdminContestParticipants,
  exportAdminContestScoreboardSnapshot,
  fetchAdminContestDetail,
  releaseAdminContestScoreboard,
  relockAdminContestScoreboard,
  updateAdminContest,
} from "../services/contests";
import { fetchProblems } from "../services/problems";
import { formatContestStatus, formatDateTime } from "../utils/format";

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
  const [participants, setParticipants] = useState([]);
  const [scoreboardSnapshots, setScoreboardSnapshots] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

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
    setScoreboardSnapshots(contest.scoreboard_snapshots ?? []);
  }

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      try {
        const [problems, contest] = await Promise.all([
          fetchProblems({ page_size: 200 }),
          isCreateMode ? Promise.resolve(null) : fetchAdminContestDetail(id),
        ]);

        if (cancelled) {
          return;
        }

        setAllProblems(problems.items ?? []);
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

  const selectedProblems = useMemo(
    () => selectedProblemIds.map((problemId) => allProblems.find((problem) => problem.id === problemId)).filter(Boolean),
    [allProblems, selectedProblemIds],
  );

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
    <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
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

      <aside className="grid gap-6">
        <div className="panel p-8">
          <div className="mb-5">
            <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Contest Problems</div>
            <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">题目编排</h2>
            <p className="mt-3 text-sm leading-6 text-[color:var(--theme-text)]">
              勾选的顺序就是当前比赛内的题目顺序。比赛提交会校验题目必须属于该比赛。
            </p>
          </div>

          <div className="grid gap-3">
            {allProblems.map((problem) => {
              const checked = selectedProblemIds.includes(problem.id);
              return (
                <label
                  key={problem.id}
                  className={`flex cursor-pointer items-center justify-between gap-4 rounded-2xl border px-4 py-4 transition ${
                    checked ? "border-sky-400/40 bg-sky-500/10" : "border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)]"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input checked={checked} onChange={() => toggleProblem(problem.id)} type="checkbox" />
                    <div>
                      <div className="text-sm font-semibold text-[color:var(--theme-title)]">{problem.title}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-muted)]">/{problem.slug}</div>
                    </div>
                  </div>
                  <div className="text-sm text-[color:var(--theme-text)]">{problem.difficulty}</div>
                </label>
              );
            })}
          </div>
        </div>

        <div className="panel p-8">
          <div className="text-xs font-semibold uppercase tracking-[0.28em] text-[color:var(--theme-accent-soft)]">Preview</div>
          <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">{form.title || "未命名比赛"}</h2>
          <div className="mt-4 grid gap-3 text-sm text-[color:var(--theme-text)]">
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
              状态：{formatContestStatus(form.start_time, form.end_time)}
            </div>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
              开始：{formatDateTime(toIsoValue(form.start_time))}
            </div>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
              结束：{formatDateTime(toIsoValue(form.end_time))}
            </div>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
              封榜：{formatDateTime(toIsoValue(form.freeze_time))}
            </div>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
              榜单：{form.scoreboard_released_at ? `已揭榜（${formatDateTime(toIsoValue(form.scoreboard_released_at))}）` : "未揭榜"}
            </div>
            <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
              已选题目：{selectedProblems.length}
            </div>
          </div>

          <div className="mt-5 grid gap-3">
            {selectedProblems.map((problem, index) => (
              <div key={problem.id} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-4 text-sm text-[color:var(--theme-text)]">
                #{index + 1} {problem.title}
              </div>
            ))}
          </div>
        </div>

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
      </aside>
    </div>
  );
}
