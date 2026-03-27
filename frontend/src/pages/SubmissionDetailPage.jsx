import { Suspense, lazy, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { StatusBadge } from "../components/ui/StatusBadge";
import { fetchSubmissionDetail } from "../services/submissions";
import { formatDateTime, formatDurationMs, formatLanguage, formatMemoryKb } from "../utils/format";

const SubmissionCodeViewer = lazy(() =>
  import("../components/submission/SubmissionCodeViewer").then((module) => ({ default: module.SubmissionCodeViewer })),
);

function getPrimaryJudgeResult(judgeResults) {
  return judgeResults.find((item) => item.status !== "AC") ?? null;
}

function renderOutputContent(value, emptyLabel) {
  if (!value) {
    return <span className="text-[color:var(--theme-muted)]">{emptyLabel}</span>;
  }

  return value;
}

function ResultMetaTable({ submission, judgeResults }) {
  const maxExecutionTime = judgeResults.length ? Math.max(...judgeResults.map((item) => item.execution_time_ms ?? 0)) : null;
  const memoryValues = judgeResults.map((item) => item.memory_kb).filter((item) => item !== null && item !== undefined && item > 0);
  const maxMemoryKb = memoryValues.length ? Math.max(...memoryValues) : null;
  const authorLabel = submission.author_username ?? `User #${submission.user_id}`;
  const problemLabel = submission.problem_title ?? `Problem #${submission.problem_id}`;
  const problemTarget = submission.problem_public_id || submission.problem_slug || submission.problem_id;

  const columns = [
    { label: "#", value: submission.id },
    {
      label: "Author",
      value: submission.author_username ? (
        <Link className="font-medium text-[color:var(--theme-accent-soft)] hover:underline" to={`/users/${encodeURIComponent(submission.author_username)}`}>
          {authorLabel}
        </Link>
      ) : (
        authorLabel
      ),
    },
    {
      label: "Problem",
      value: (
        <Link className="font-medium text-[color:var(--theme-accent-soft)] hover:underline" to={`/problems/${encodeURIComponent(String(problemTarget))}`}>
          {problemLabel}
        </Link>
      ),
    },
    { label: "Lang", value: formatLanguage(submission.language) },
    { label: "Verdict", value: <span className="inline-flex"><StatusBadge status={submission.status} /></span> },
    { label: "Time", value: formatDurationMs(maxExecutionTime) },
    { label: "Memory", value: formatMemoryKb(maxMemoryKb) },
    { label: "Sent", value: formatDateTime(submission.created_at) },
  ];

  return (
    <div className="overflow-hidden rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)]">
      <div className="grid grid-cols-2 border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-muted)] md:grid-cols-4 xl:grid-cols-8">
        {columns.map((column) => (
          <div key={column.label} className="border-r border-[color:var(--theme-panel-border)] px-4 py-3 last:border-r-0">
            {column.label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 text-sm text-[color:var(--theme-title)] md:grid-cols-4 xl:grid-cols-8">
        {columns.map((column) => (
          <div key={column.label} className="flex min-h-16 items-center border-r border-[color:var(--theme-panel-border)] px-4 py-4 last:border-r-0">
            <div className="min-w-0 break-words">{column.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CompactResultTable({ judgeResults }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)]">
      <div className="grid grid-cols-[100px_100px_120px_120px_1fr] border-b border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-muted)]">
        <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">Case</div>
        <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">Verdict</div>
        <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">Time</div>
        <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">Memory</div>
        <div className="px-4 py-3">Note</div>
      </div>
      <div className="divide-y divide-[color:var(--theme-panel-border)]">
        {judgeResults.map((result) => (
          <div key={result.id} className="grid grid-cols-[100px_100px_120px_120px_1fr] items-center text-sm text-[color:var(--theme-title)]">
            <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">#{result.testcase_index}</div>
            <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">
              <StatusBadge status={result.status} />
            </div>
            <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">{formatDurationMs(result.execution_time_ms)}</div>
            <div className="border-r border-[color:var(--theme-panel-border)] px-4 py-3">{formatMemoryKb(result.memory_kb)}</div>
            <div className="truncate px-4 py-3 text-[color:var(--theme-text)]">
              {result.status === "WA" ? "输出不匹配" : result.status === "AC" ? "通过" : result.stderr || "--"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function SubmissionDetailPage() {
  const { id } = useParams();
  const [submission, setSubmission] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let stopped = false;
    let timeoutId = null;
    let nextDelayMs = 2000;

    function clearScheduledLoad() {
      if (timeoutId) {
        window.clearTimeout(timeoutId);
        timeoutId = null;
      }
    }

    function scheduleNextLoad() {
      clearScheduledLoad();
      timeoutId = window.setTimeout(() => {
        void loadSubmission();
      }, nextDelayMs);
      nextDelayMs = Math.min(nextDelayMs + 2000, 10000);
    }

    async function loadSubmission() {
      try {
        const data = await fetchSubmissionDetail(id);
        if (stopped) {
          return;
        }

        setSubmission(data);
        setError("");
        setIsLoading(false);

        if (data.status === "PENDING" || data.status === "RUNNING") {
          scheduleNextLoad();
        } else {
          clearScheduledLoad();
        }
      } catch (loadError) {
        if (!stopped) {
          setError(loadError.message);
          setIsLoading(false);
          clearScheduledLoad();
        }
      }
    }

    void loadSubmission();

    return () => {
      stopped = true;
      clearScheduledLoad();
    };
  }, [id]);

  if (isLoading) {
    return <div className="panel p-6 text-sm text-[color:var(--theme-text)]">提交详情加载中...</div>;
  }

  if (error) {
    return <EmptyState title="提交详情加载失败" description={error} action={<Link className="ghost-button" to="/submissions">返回提交记录</Link>} />;
  }

  if (!submission) {
    return <EmptyState title="未找到提交记录" description="该提交不存在，或当前用户无权查看。" />;
  }

  const judgeResults = submission.judge_results ?? [];
  const defaultCodeHeight = 420;
  return (
    <div className="grid gap-4">
      <section className="panel p-5">
        <PageHeader
          eyebrow={`Submission #${id}`}
          title="提交详情"
          actions={
            <Link className="ghost-button" to="/submissions">
              返回提交列表
            </Link>
          }
        />
        <ResultMetaTable submission={submission} judgeResults={judgeResults} />
      </section>

      <section className="panel p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-accent-soft)]">Source</div>
            <h2 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">源代码</h2>
          </div>
        </div>
        <div className="submission-code-shell">
          <Suspense fallback={<div className="submission-code-loading" style={{ minHeight: `${defaultCodeHeight}px` }}>源码高亮加载中...</div>}>
            <SubmissionCodeViewer value={submission.source_code ?? ""} language={submission.language} height={defaultCodeHeight} />
          </Suspense>
        </div>
      </section>

      <section className="panel p-5">
        <div className="mb-4">
          <div className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--theme-accent-soft)]">Judge Results</div>
          <h2 className="mt-2 text-xl font-semibold text-[color:var(--theme-title)]">测试点结果</h2>
        </div>
        {judgeResults.length === 0 ? (
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-6 text-sm text-[color:var(--theme-text)]">
            暂无测试点结果，请等待判题继续推进。
          </div>
        ) : (
          <CompactResultTable judgeResults={judgeResults} />
        )}
      </section>
    </div>
  );
}
