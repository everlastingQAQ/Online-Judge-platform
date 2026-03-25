import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { ProblemCard } from "../components/problem/ProblemCard";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { SelectField } from "../components/ui/SelectField";
import { fetchProblems } from "../services/problems";

export function ProblemsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [problemPage, setProblemPage] = useState({
    items: [],
    total: 0,
    page: 1,
    page_size: 12,
    total_pages: 1,
    available_tags: [],
  });
  const search = searchParams.get("q") ?? "";
  const difficulty = searchParams.get("difficulty") ?? "";
  const tag = searchParams.get("tag") ?? "";
  const solved = searchParams.get("solved") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const difficultyOptions = [
    { value: "", label: "全部难度" },
    { value: "easy", label: "easy" },
    { value: "medium", label: "medium" },
    { value: "hard", label: "hard" },
  ];
  const tagOptions = [{ value: "", label: "全部标签" }, ...problemPage.available_tags.map((tagItem) => ({ value: tagItem, label: tagItem }))];
  const statusOptions = [
    { value: "", label: "全部状态" },
    { value: "true", label: "已通过" },
    { value: "false", label: "未通过" },
  ];

  useEffect(() => {
    let cancelled = false;

    async function loadProblems() {
      try {
        const data = await fetchProblems({
          q: search,
          difficulty,
          tag,
          solved,
          page,
        });
        if (!cancelled) {
          setProblemPage(data);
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

    loadProblems();
    return () => {
      cancelled = true;
    };
  }, [search, difficulty, tag, solved, page]);

  function updateParams(updates, resetPage = true) {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (value === undefined || value === null || value === "") {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    if (resetPage) {
      next.delete("page");
    }
    setSearchParams(next);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Problems"
        title="题目列表"
        description="支持分页、标签和通过状态筛选，更适合日常刷题和找题。"
        actions={
          <Link className="ghost-button" to="/submissions">
            查看提交记录
          </Link>
        }
      />

      <div className="mb-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-2 md:col-span-2 xl:col-span-4">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">Search</span>
          <input
            className="input-field"
            placeholder="搜索题目标题"
            value={search}
            onChange={(event) => updateParams({ q: event.target.value })}
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">Difficulty</span>
          <SelectField options={difficultyOptions} value={difficulty} onChange={(nextValue) => updateParams({ difficulty: nextValue })} />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">Tag</span>
          <SelectField options={tagOptions} value={tag} onChange={(nextValue) => updateParams({ tag: nextValue })} />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">Status</span>
          <SelectField options={statusOptions} value={solved} onChange={(nextValue) => updateParams({ solved: nextValue })} />
        </label>

        <div className="flex items-end justify-between gap-3">
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
            共 {problemPage.total} 题
          </div>
          <button
            className="ghost-button"
            type="button"
            onClick={() => setSearchParams(new URLSearchParams())}
          >
            清空筛选
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">题目加载中...</div>
      ) : error ? (
        <EmptyState title="题目列表加载失败" description={error} />
      ) : problemPage.items.length === 0 ? (
        <EmptyState title="没有匹配题目" description="调整搜索词、标签、难度或通过状态后再试一次。" />
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-5 lg:grid-cols-2">
            {problemPage.items.map((problem, index) => (
              <ProblemCard
                key={problem.id}
                problem={problem}
                displayNumber={Math.max(problemPage.total - (problemPage.page - 1) * problemPage.page_size - index, 1)}
              />
            ))}
          </div>

          <div className="panel flex items-center justify-between px-5 py-4">
            <button
              className="ghost-button"
              type="button"
              disabled={problemPage.page <= 1}
              onClick={() => updateParams({ page: Math.max(1, problemPage.page - 1) }, false)}
            >
              上一页
            </button>
            <div className="text-sm text-[color:var(--theme-muted)]">
              第 {problemPage.page} / {problemPage.total_pages} 页
            </div>
            <button
              className="ghost-button"
              type="button"
              disabled={problemPage.page >= problemPage.total_pages}
              onClick={() => updateParams({ page: Math.min(problemPage.total_pages, problemPage.page + 1) }, false)}
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
