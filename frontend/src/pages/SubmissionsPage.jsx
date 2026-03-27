import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { SubmissionRow } from "../components/submission/SubmissionRow";
import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Pagination } from "../components/ui/Pagination";
import { SelectField } from "../components/ui/SelectField";
import { useAuth } from "../hooks/useAuth";
import { fetchMySubmissions, fetchSubmissions } from "../services/submissions";
import { fetchProblems } from "../services/problems";
import { fetchContests } from "../services/contests";
import { formatDateTime, formatLanguage } from "../utils/format";
import { isAdminRole } from "../utils/roles";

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
  { value: "c11", label: "C11 (GCC 13)" },
  { value: "cpp20", label: "C++20 (GCC 13)" },
  { value: "csharp", label: "C# (.NET 8)" },
  { value: "go", label: "Go 1.22" },
  { value: "java17", label: "Java 17 (OpenJDK 17)" },
  { value: "javascript", label: "JavaScript (Node 20)" },
  { value: "kotlin", label: "Kotlin 2.1" },
  { value: "php", label: "PHP 8.3" },
  { value: "python311", label: "Python 3.11" },
  { value: "rust", label: "Rust 1.77" },
];

const defaultPage = {
  items: [],
  total: 0,
  page: 1,
  page_size: 20,
  total_pages: 1,
};

const problemFilterPageSize = 60;

export function SubmissionsPage() {
  const { user } = useAuth();
  const canOpenAllSubmissionDetails = isAdminRole(user?.role);
  const { showFeedback } = useActionFeedback();
  const [searchParams, setSearchParams] = useSearchParams();
  const scope = searchParams.get("scope") === "mine" ? "mine" : "all";
  const statusFilter = searchParams.get("status") ?? "";
  const languageFilter = searchParams.get("language") ?? "";
  const queryFilter = searchParams.get("q") ?? "";
  const problemFilter = searchParams.get("problem_id") ?? "";
  const contestFilter = searchParams.get("contest_id") ?? "";
  const problemTitleFilter = searchParams.get("problem_title") ?? "";
  const requestedPage = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
  const page = requestedPage;
  const [submissionPage, setSubmissionPage] = useState(defaultPage);
  const [problems, setProblems] = useState([]);
  const [contests, setContests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function fetchAllProblemsForFilter() {
      const firstPage = await fetchProblems({ page: 1, page_size: problemFilterPageSize });
      const totalPages = firstPage?.total_pages ?? 1;
      if (totalPages <= 1) {
        return firstPage;
      }

      const remainingPages = await Promise.all(
        Array.from({ length: totalPages - 1 }, (_, index) =>
          fetchProblems({ page: index + 2, page_size: problemFilterPageSize }),
        ),
      );

      return {
        ...firstPage,
        items: [firstPage.items ?? [], ...remainingPages.map((pageData) => pageData.items ?? [])].flat(),
      };
    }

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
          fetchAllProblemsForFilter(),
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
  const currentProblem = problems.find((problem) => String(problem.id) === String(problemFilter));
  const currentContest = contests.find((contest) => String(contest.id) === String(contestFilter));
  const scopedProblemTitle = currentProblem?.title ?? problemTitleFilter;
  const visibleTotalPages = submissionPage.total_pages || 1;
  const visibleTotalRecords = submissionPage.total || 0;
  const pageDescription = problemFilter
    ? `当前展示${scopedProblemTitle ? `「${scopedProblemTitle}」` : "该题"}的提交记录，可继续叠加状态、语言和比赛来源筛选。`
    : "按 OJ 表格方式查看全站提交，或切换为只看我的提交。";

  return (
    <div>
      <PageHeader
        eyebrow="Submissions"
        title="提交记录"
        description={pageDescription}
      />

      {problemFilter || contestFilter ? (
        <div className="panel mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="grid gap-1">
            <div className="text-sm font-semibold text-[color:var(--theme-title)]">
              {problemFilter ? `当前题目：${scopedProblemTitle || `Problem #${problemFilter}`}` : "当前已按比赛来源筛选"}
            </div>
            <div className="text-sm text-[color:var(--theme-text-muted)]">
              {contestFilter
                ? `比赛来源：${contestFilter === "-1" ? "练习提交" : currentContest?.title ?? `Contest #${contestFilter}`}`
                : "只显示当前题目的提交记录。"}
            </div>
          </div>
          <button
            className="ghost-button"
            type="button"
            onClick={() => {
              const next = new URLSearchParams(searchParams);
              next.delete("problem_id");
              next.delete("problem_title");
              next.delete("contest_id");
              next.delete("page");
              setSearchParams(next);
              showFeedback("已返回完整提交记录。", { tone: "success" });
            }}
          >
            查看全部提交
          </button>
        </div>
      ) : null}

      <div className="mb-5 flex flex-wrap gap-3">
        {toggleOptions.map((option) => {
          const isActive = scope === option.key;
          return (
            <button
              key={option.key}
              type="button"
              onClick={() => {
                updateScope(option.key);
                showFeedback(option.key === "mine" ? "已切换到我的提交。" : "已切换到全部提交。", { tone: "success" });
              }}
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
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">搜索</span>
          <input
            className="input-field"
            placeholder="按提交号、题目标题或作者搜索"
            value={queryFilter}
            onChange={(event) => updateFilter("q", event.target.value)}
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">状态</span>
          <SelectField options={statusOptions} value={statusFilter} onChange={(nextValue) => updateFilter("status", nextValue)} />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">语言</span>
          <SelectField options={languageOptions} value={languageFilter} onChange={(nextValue) => updateFilter("language", nextValue)} />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">题目</span>
          <SelectField
            options={[{ value: "", label: "全部题目" }, ...problems.map((problem) => ({ value: String(problem.id), label: problem.title }))]}
            value={problemFilter}
            onChange={(nextValue) => updateFilter("problem_id", nextValue)}
          />
        </label>

        <label className="grid gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">比赛来源</span>
          <SelectField
            options={[
              { value: "", label: "全部来源" },
              { value: "-1", label: "练习提交" },
              ...contests.map((contest) => ({ value: String(contest.id), label: contest.title })),
            ]}
            value={contestFilter}
            onChange={(nextValue) => updateFilter("contest_id", nextValue)}
          />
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
            <span>共 {visibleTotalRecords} 条记录</span>
            <span>第 {Math.min(submissionPage.page, visibleTotalPages)} / {visibleTotalPages} 页</span>
          </div>

          <div className="grid grid-cols-[110px_180px_minmax(220px,1.3fr)_190px_130px_110px_110px_170px] border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-3 text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-text-muted)]">
            <span>#</span>
            <span>Author</span>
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
                showAuthor
                canOpen={submission.user_id === user?.id || canOpenAllSubmissionDetails}
              />
            ))}
          </div>

          <Pagination
            className="border-t border-[color:var(--theme-panel-border)] px-4 py-3"
            currentPage={submissionPage.page}
            totalPages={visibleTotalPages}
            onPageChange={(nextPage) => {
              updatePage(nextPage);
              showFeedback(`已切换到第 ${nextPage} 页。`, { tone: "info" });
            }}
          />
        </div>
      )}
    </div>
  );
}
