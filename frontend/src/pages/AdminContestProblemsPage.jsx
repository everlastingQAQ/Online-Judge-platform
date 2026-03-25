import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchAdminProblems } from "../services/admin";
import { fetchAdminContestDetail, updateAdminContest } from "../services/contests";

const problemPageSize = 50;

export function AdminContestProblemsPage() {
  const { id } = useParams();
  const [contest, setContest] = useState(null);
  const [allProblems, setAllProblems] = useState([]);
  const [selectedProblemIds, setSelectedProblemIds] = useState([]);
  const [problemQuery, setProblemQuery] = useState("");
  const [problemPage, setProblemPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadPage() {
      try {
        const [problems, contestDetail] = await Promise.all([
          fetchAdminProblems(),
          fetchAdminContestDetail(id),
        ]);

        if (cancelled) {
          return;
        }

        setAllProblems(Array.isArray(problems) ? problems : []);
        setContest(contestDetail);
        setSelectedProblemIds(contestDetail.problems.map((item) => item.problem.id));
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
  }, [id]);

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

  async function handleSave() {
    if (!contest) {
      return;
    }
    if (selectedProblemIds.length === 0) {
      setError("至少选择一道比赛题目。");
      return;
    }

    setIsSaving(true);
    try {
      const updated = await updateAdminContest(contest.id, {
        title: contest.title,
        slug: contest.slug,
        description: contest.description,
        start_time: contest.start_time,
        end_time: contest.end_time,
        freeze_time: contest.freeze_time,
        scoreboard_released_at: contest.scoreboard_released_at,
        is_published: contest.is_published,
        problem_ids: selectedProblemIds,
      });
      setContest(updated);
      setSelectedProblemIds(updated.problems.map((item) => item.problem.id));
      setMessage("题目编排已保存。");
      setError("");
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">题目编排数据加载中...</div>;
  }

  if (error && !contest) {
    return <EmptyState title="题目编排加载失败" description={error} action={<Link className="ghost-button" to="/admin/contests">返回比赛管理</Link>} />;
  }

  if (!contest) {
    return <EmptyState title="未找到比赛" description="该比赛不存在。" action={<Link className="ghost-button" to="/admin/contests">返回比赛管理</Link>} />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Contest Problems"
          title={`${contest.title} · 题目编排`}
          description="题目编排已拆到独立页面。勾选顺序就是比赛题目顺序，列表不会因为勾选而自动跳位。"
          actions={
            <div className="flex gap-3">
              <Link className="ghost-button" to={`/admin/contests/${contest.id}`}>
                返回比赛编辑
              </Link>
              <button className="primary-button" type="button" disabled={isSaving} onClick={handleSave}>
                {isSaving ? "保存中..." : "保存编排"}
              </button>
            </div>
          }
        />

        {error ? <div className="mb-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-200">{error}</div> : null}
        {message ? <div className="mb-4 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}

        <div className="mb-5 rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">已选题目</div>
              <div className="mt-1 text-sm text-[color:var(--theme-text)]">按比赛顺序显示，勾选新题后会出现在这里。</div>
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
      </section>
    </div>
  );
}
