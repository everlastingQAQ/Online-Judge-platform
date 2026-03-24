import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { SubmissionRow } from "../components/submission/SubmissionRow";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { fetchMySubmissions, fetchSubmissions } from "../services/submissions";
import { fetchProblems } from "../services/problems";
import { fetchContests } from "../services/contests";
import { formatDateTime, formatLanguage } from "../utils/format";

const statusOptions = [
  { value: "", label: "全部状态" },
  { value: "PENDING", label: "PENDING" },
  { value: "RUNNING", label: "RUNNING" },
  { value: "AC", label: "AC" },
  { value: "WA", label: "WA" },
  { value: "TLE", label: "TLE" },
  { value: "RE", label: "RE" },
  { value: "CE", label: "CE" },
];

const languageOptions = [
  { value: "", label: "全部语言" },
  { value: "cpp20", label: "C++20" },
  { value: "python311", label: "Python 3.11" },
];

const defaultPage = {
  items: [],
  total: 0,
  page: 1,
  page_size: 20,
  total_pages: 1,
};

export function SubmissionsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = searchParams.get("scope") === "mine" ? "mine" : "all";
  const statusFilter = searchParams.get("status") ?? "";
  const languageFilter = searchParams.get("language") ?? "";
  const queryFilter = searchParams.get("q") ?? "";
  const problemFilter = searchParams.get("problem_id") ?? "";
  const contestFilter = searchParams.get("contest_id") ?? "";
  const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const [submissionPage, setSubmissionPage] = useState(defaultPage);
  const [problems, setProblems] = useState([]);
  const [contests, setContests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function loadSubmissions() {
      try {
        const filters = {
          status: statusFilter,
          language: languageFilter,
          q: queryFilter,
          problem_id: problemFilter,
          contest_id: contestFilter,
          page,
        };
        const [data, problemsData, contestsData] = await Promise.all([
          scope === "mine" ? fetchMySubmissions(filters) : fetchSubmissions(filters),
          fetchProblems({ page_size: 200 }),
          fetchContests(),
        ]);
        if (!cancelled) {
          setSubmissionPage(data);
          setProblems(problemsData.items ?? []);
          setContests(contestsData);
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

    loadSubmissions();
    return () => {
      cancelled = true;
    };
  }, [scope, statusFilter, languageFilter, queryFilter, problemFilter, contestFilter, page]);

  function updateFilter(key, value) {
    const next = new URLSearchParams(searchParams);
    if (!value) {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    next.delete("page");
    if (scope === "mine") {
      next.set("scope", "mine");
    } else {
      next.delete("scope");
    }
    setSearchParams(next);
  }

  function updateScope(nextScope) {
    const next = new URLSearchParams(searchParams);
    next.delete("page");
    if (nextScope === "mine") {
      next.set("scope", "mine");
    } else {
      next.delete("scope");
    }
    setSearchParams(next);
  }

  function updatePage(nextPage) {
    const next = new URLSearchParams(searchParams);
    if (nextPage <= 1) {
      next.delete("page");
    } else {
      next.set("page", String(nextPage));
    }
    if (scope === "mine") {
      next.set("scope", "mine");
    }
    setSearchParams(next);
  }

  const toggleOptions = [
    { key: "all", label: "全部提交" },
    { key: "mine", label: "我的提交" },
  ];

  return (
    <div>
      <PageHeader
        eyebrow="Submissions"
        title="提交记录"
        description="按 OJ 表格方式查看全站提交，或切换为只看我的提交。"
      />

      <div className="mb-5 flex flex-wrap gap-3">
        {toggleOptions.map((option) => {
          const isActive = scope === option.key;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => updateScope(option.key)}
              className={[
                "rounded-full border px-4 py-2 text-sm transition",
                isActive
                  ? "border-[color:var(--theme-tab-active-bg)] bg-[color:var(--theme-tab-active-bg)] text-[color:var(--theme-tab-active-text)]"
                  : "border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] text-[color:var(--theme-text)] hover:border-[color:var(--theme-accent-border)] hover:bg-[color:var(--theme-hover-bg)] hover:text-[color:var(--theme-title)]",
              ].join(" ")}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="panel mb-5 grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-4">
        <label className="grid gap-2 md:col-span-2 xl:col-span-4">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">搜索</span>
          <input
            className="input-field"
            placeholder="按提交号、题目标题、Slug 或作者搜索"
            value={queryFilter}
            onChange={(event) => updateFilter("q", event.target.value)}
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">状态</span>
          <select className="input-field" value={statusFilter} onChange={(event) => updateFilter("status", event.target.value)}>
            {statusOptions.map((option) => (
              <option key={option.value || "all-status"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">语言</span>
          <select className="input-field" value={languageFilter} onChange={(event) => updateFilter("language", event.target.value)}>
            {languageOptions.map((option) => (
              <option key={option.value || "all-language"} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">题目</span>
          <select className="input-field" value={problemFilter} onChange={(event) => updateFilter("problem_id", event.target.value)}>
            <option value="">全部题目</option>
            {problems.map((problem) => (
              <option key={problem.id} value={problem.id}>
                {problem.title}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">比赛来源</span>
          <select className="input-field" value={contestFilter} onChange={(event) => updateFilter("contest_id", event.target.value)}>
            <option value="">全部来源</option>
            <option value="-1">练习提交</option>
            {contests.map((contest) => (
              <option key={contest.id} value={contest.id}>
                {contest.title}
              </option>
            ))}
          </select>
        </label>
      </div>

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">提交记录加载中...</div>
      ) : error ? (
        <EmptyState title="提交记录加载失败" description={error} />
      ) : submissionPage.items.length === 0 ? (
        <EmptyState title="还没有提交记录" description={scope === "mine" ? "当前账号还没有提交记录。" : "当前还没有可展示的提交记录。"} />
      ) : (
        <div className="panel overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-[color:var(--theme-panel-border)] px-4 py-3 text-xs text-[color:var(--theme-text-muted)]">
            <span>共 {submissionPage.total} 条记录</span>
            <span>第 {submissionPage.page} / {submissionPage.total_pages} 页</span>
          </div>

          <div
            className={[
              "grid border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]",
              scope === "all"
                ? "grid-cols-[110px_180px_minmax(220px,1.3fr)_150px_130px_110px_110px_170px]"
                : "grid-cols-[110px_minmax(220px,1.4fr)_150px_130px_110px_110px_170px]",
            ].join(" ")}
          >
            <span>#</span>
            {scope === "all" ? <span>Author</span> : null}
            <span>Problem</span>
            <span>Lang</span>
            <span>Verdict</span>
            <span>Time</span>
            <span>Memory</span>
            <span>Sent</span>
          </div>

          <div className="grid">
            {submissionPage.items.map((submission) => (
              <SubmissionRow
                key={submission.id}
                submission={{
                  ...submission,
                  languageLabel: formatLanguage(submission.language),
                  createdAtLabel: formatDateTime(submission.created_at),
                }}
                showAuthor={scope === "all"}
                canOpen={submission.user_id === user?.id}
              />
            ))}
          </div>

          <div className="flex items-center justify-between border-t border-[color:var(--theme-panel-border)] px-4 py-3">
            <button
              className="ghost-button"
              type="button"
              disabled={submissionPage.page <= 1}
              onClick={() => updatePage(submissionPage.page - 1)}
            >
              上一页
            </button>
            <div className="text-sm text-[color:var(--theme-text-muted)]">每页 {submissionPage.page_size} 条</div>
            <button
              className="ghost-button"
              type="button"
              disabled={submissionPage.page >= submissionPage.total_pages}
              onClick={() => updatePage(submissionPage.page + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
