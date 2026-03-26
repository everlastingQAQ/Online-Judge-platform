import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { Pagination } from "../components/ui/Pagination";
import { SelectField } from "../components/ui/SelectField";
import { fetchJudgeOverview, retryFailedSubmissionsBatch, retrySubmissionByAdmin } from "../services/judge";
import { formatDateTime, formatLanguage } from "../utils/format";

const judgeFailureStatusOptions = [
  { value: "", label: "全部失败状态" },
  { value: "WA", label: "WA" },
  { value: "TLE", label: "TLE" },
  { value: "RE", label: "RE" },
  { value: "CE", label: "CE" },
];

function formatMemory(value) {
  if (!value) {
    return "--";
  }
  return value >= 1024 ? `${(value / 1024).toFixed(1)} MB` : `${value} KB`;
}

function statusLabel(status) {
  if (status === "healthy") {
    return "正常";
  }
  if (status === "stale") {
    return "超时";
  }
  return "离线";
}

function statusTone(status) {
  if (status === "healthy") {
    return "text-emerald-700 dark:text-emerald-300";
  }
  if (status === "stale") {
    return "text-amber-700 dark:text-amber-200";
  }
  return "text-rose-700 dark:text-rose-200";
}

function CombinedTrendPanel({ acceptedPoints, wrongAnswerPoints }) {
  const chartPoints = acceptedPoints.map((point, index) => ({
    hour: point.hour,
    accepted: point.count,
    wrongAnswer: wrongAnswerPoints[index]?.count ?? 0,
  }));
  const hasAnySubmission = chartPoints.some((point) => point.accepted > 0 || point.wrongAnswer > 0);
  const maxCount = Math.max(...chartPoints.map((item) => Math.max(item.accepted, item.wrongAnswer)), 1);

  return (
    <section className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">最近 24 小时 AC / WA</div>
        <div className="flex items-center gap-4 text-xs text-[color:var(--theme-text-muted)]">
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            AC
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
            WA
          </span>
        </div>
      </div>
      {hasAnySubmission ? (
        <div className="mt-4 flex items-end gap-2 overflow-x-auto">
          {chartPoints.map((point) => {
            const acceptedHeight = point.accepted > 0 ? Math.max(10, Math.round((point.accepted / maxCount) * 104)) : 4;
            const wrongAnswerHeight = point.wrongAnswer > 0 ? Math.max(10, Math.round((point.wrongAnswer / maxCount) * 104)) : 4;
            return (
              <div key={point.hour} className="flex min-w-10 flex-col items-center gap-2">
                <div className="flex items-end gap-1">
                  <div
                    className="w-3 rounded-t bg-emerald-400/85"
                    style={{ height: `${acceptedHeight}px` }}
                    title={`${point.hour} AC: ${point.accepted}`}
                  />
                  <div
                    className="w-3 rounded-t bg-rose-400/85"
                    style={{ height: `${wrongAnswerHeight}px` }}
                    title={`${point.hour} WA: ${point.wrongAnswer}`}
                  />
                </div>
                <div className="text-[10px] text-[color:var(--theme-muted)]">{new Date(point.hour).getHours()}:00</div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-5 text-sm text-[color:var(--theme-text-muted)]">
          最近 24 小时还没有提交
        </div>
      )}
    </section>
  );
}

export function AdminJudgePage() {
  const failedPageSize = 50;
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIds, setSelectedIds] = useState([]);
  const [failedPage, setFailedPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRetryingBatch, setIsRetryingBatch] = useState(false);
  const [retryingSubmissionId, setRetryingSubmissionId] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadOverview(nextStatus = statusFilter) {
    try {
      const data = await fetchJudgeOverview({ status: nextStatus });
      setOverview(data);
      setSelectedIds([]);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadOverview(statusFilter);
  }, [statusFilter]);

  const failedSubmissionIds = useMemo(
    () => (overview?.recent_failed_submissions ?? []).map((submission) => submission.id),
    [overview],
  );
  const failedSubmissionTotalPages = Math.max(1, Math.ceil((overview?.recent_failed_submissions?.length ?? 0) / failedPageSize));
  const paginatedFailedSubmissions = useMemo(() => {
    const items = overview?.recent_failed_submissions ?? [];
    const start = (failedPage - 1) * failedPageSize;
    return items.slice(start, start + failedPageSize);
  }, [failedPage, overview]);
  const isAllSelected = failedSubmissionIds.length > 0 && failedSubmissionIds.every((submissionId) => selectedIds.includes(submissionId));
  const canViewFailedSubmissions = Boolean(overview?.can_view_failed_submissions);

  useEffect(() => {
    setFailedPage(1);
  }, [statusFilter, overview?.recent_failed_submissions?.length]);

  useEffect(() => {
    if (failedPage > failedSubmissionTotalPages) {
      setFailedPage(failedSubmissionTotalPages);
    }
  }, [failedPage, failedSubmissionTotalPages]);

  function toggleSelection(submissionId) {
    setSelectedIds((current) =>
      current.includes(submissionId) ? current.filter((item) => item !== submissionId) : [...current, submissionId],
    );
  }

  return (
    <div>
      <PageHeader
        eyebrow="Judge"
        title="判题监控"
        description={canViewFailedSubmissions ? "查看当前队列长度、运行状态、AC/WA 趋势和最近失败提交，并支持管理员筛选与重试。" : "查看当前队列长度、运行状态和 AC/WA 趋势。最近失败提交仅对管理员可见。"}
        actions={
          <div className="flex flex-nowrap items-center gap-3">
            {canViewFailedSubmissions ? (
              <SelectField className="min-w-44" options={judgeFailureStatusOptions} value={statusFilter} onChange={setStatusFilter} />
            ) : null}
            <button className="ghost-button whitespace-nowrap" type="button" onClick={() => {
              setIsRefreshing(true);
              setIsLoading(true);
              loadOverview().finally(() => {
                setIsRefreshing(false);
              });
            }}>
              {isRefreshing ? "刷新中..." : "刷新"}
            </button>
          </div>
        }
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">判题监控加载中...</div>
      ) : error ? (
        <EmptyState title="判题监控加载失败" description={error} />
      ) : !overview ? (
        <EmptyState title="没有可展示的监控信息" description="请稍后再试。" />
      ) : (
        <div className="grid gap-6">
          {message ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
          {overview.queue_error ? <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-100">Redis 队列读取异常：{overview.queue_error}</div> : null}
          {!canViewFailedSubmissions ? (
            <div className="rounded-2xl border border-sky-400/30 bg-sky-500/10 px-4 py-3 text-sm text-sky-800 dark:text-sky-100">
              当前以{user ? "普通用户" : "游客"}身份查看监控概览。最近失败提交和重试操作仅管理员可见。
            </div>
          ) : null}

          <section className="grid gap-4 md:grid-cols-6">
            {[
              { label: "Judge Backend", value: overview.judge_backend },
              { label: "AC", value: overview.accepted_count },
              { label: "Queue", value: overview.queue_length ?? "--" },
              { label: "Pending", value: overview.pending_count },
              { label: "Running", value: overview.running_count },
              { label: "Failed", value: overview.failed_count },
            ].map((item) => (
              <div key={item.label} className="panel p-5">
                <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">{item.label}</div>
                <div className="mt-3 text-3xl font-semibold text-[color:var(--theme-title)]">{item.value}</div>
              </div>
            ))}
          </section>

          <section className="grid gap-4 md:grid-cols-3">
            <div className="panel p-5">
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">Worker Health</div>
              <div className={`mt-3 text-3xl font-semibold ${statusTone(overview.worker_status)}`}>{statusLabel(overview.worker_status)}</div>
              <div className="mt-3 text-sm text-[color:var(--theme-text)]">
                {overview.worker_last_seen_at ? `最后心跳：${formatDateTime(overview.worker_last_seen_at)}` : "尚未收到 worker 心跳"}
              </div>
              <div className="mt-1 text-sm text-[color:var(--theme-muted)]">
                {overview.worker_heartbeat_age_seconds !== null && overview.worker_heartbeat_age_seconds !== undefined
                  ? `${overview.worker_heartbeat_age_seconds} 秒前`
                  : "--"}
              </div>
            </div>

            <div className="panel p-5 md:col-span-2">
              <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">分类</div>
              <div className="mt-4 grid gap-3 sm:grid-cols-4">
                {Object.entries(overview.failure_breakdown).map(([status, count]) => (
                  <div key={status} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-4">
                    <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-muted)]">{status}</div>
                    <div className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">{count}</div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <CombinedTrendPanel acceptedPoints={overview.accepted_trend} wrongAnswerPoints={overview.wrong_answer_trend} />

          {canViewFailedSubmissions ? (
          <section className="panel p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-2">
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">Failed</div>
                <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">最近失败提交</h2>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-[color:var(--theme-text)]">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={() => {
                      setSelectedIds(isAllSelected ? [] : failedSubmissionIds);
                    }}
                  />
                  全选
                </label>
                <button
                  className="ghost-button"
                  type="button"
                  disabled={!selectedIds.length || isRetryingBatch}
                  onClick={async () => {
                    try {
                      setIsRetryingBatch(true);
                      const result = await retryFailedSubmissionsBatch({ submission_ids: selectedIds });
                      const messageParts = [];
                      if (result.queued_ids.length) {
                        messageParts.push(`已重试 ${result.queued_ids.length} 条提交`);
                      }
                      if (result.rejected.length) {
                        messageParts.push(`忽略 ${result.rejected.length} 条不可重试记录`);
                      }
                      setMessage(messageParts.join("，") || "未找到可重试的提交。");
                      await loadOverview();
                    } catch (submitError) {
                      setError(submitError.message);
                    } finally {
                      setIsRetryingBatch(false);
                    }
                  }}
                >
                  {isRetryingBatch ? "重试中..." : "批量重试"}
                </button>
              </div>
            </div>

            {overview.recent_failed_submissions.length ? (
              <div className="grid gap-3">
                <div className="flex items-center justify-between px-5 text-sm text-[color:var(--theme-text)]">
                  <span>第 {failedPage} / {failedSubmissionTotalPages} 页</span>
                  <span>
                    当前显示 {(failedPage - 1) * failedPageSize + 1}
                    {" - "}
                    {Math.min(failedPage * failedPageSize, overview.recent_failed_submissions.length)}
                    {" / "}
                    {overview.recent_failed_submissions.length}
                  </span>
                </div>
                <div className="grid grid-cols-[52px_0.6fr_1.3fr_0.8fr_0.8fr_0.8fr_1fr_1.2fr] gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">
                  <span />
                  <span>#</span>
                  <span>题目 / 作者</span>
                  <span>状态</span>
                  <span>耗时</span>
                  <span>内存</span>
                  <span>时间</span>
                  <span className="text-right">操作</span>
                </div>
                {paginatedFailedSubmissions.map((submission) => (
                  <div key={submission.id} className="grid grid-cols-[52px_0.6fr_1.3fr_0.8fr_0.8fr_0.8fr_1fr_1.2fr] items-center gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-4">
                    <label className="flex justify-center">
                      <input type="checkbox" checked={selectedIds.includes(submission.id)} onChange={() => toggleSelection(submission.id)} />
                    </label>
                    <div className="text-sm text-[color:var(--theme-text)]">#{submission.id}</div>
                    <div>
                      <div className="text-sm font-semibold text-[color:var(--theme-title)]">{submission.problem_title}</div>
                      <div className="mt-1 text-xs text-[color:var(--theme-text)]">{submission.author_username} / {formatLanguage(submission.language)}</div>
                      {submission.last_error ? <div className="mt-2 line-clamp-2 text-xs text-[color:var(--theme-muted)]">{submission.last_error}</div> : null}
                    </div>
                    <div className="text-sm font-semibold text-rose-700 dark:text-rose-200">{submission.status}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{submission.max_execution_time_ms ? `${submission.max_execution_time_ms} ms` : "--"}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{formatMemory(submission.max_memory_kb)}</div>
                    <div className="text-sm text-[color:var(--theme-text)]">{formatDateTime(submission.created_at)}</div>
                    <div className="flex justify-end gap-3">
                      <Link className="ghost-button" to={`/submissions/${submission.id}`}>
                        查看
                      </Link>
                      <button
                        className="ghost-button"
                        type="button"
                        disabled={retryingSubmissionId === submission.id}
                        onClick={async () => {
                          try {
                            setRetryingSubmissionId(submission.id);
                            await retrySubmissionByAdmin(submission.id);
                            setMessage(`提交 #${submission.id} 已重新入队。`);
                            await loadOverview();
                          } catch (submitError) {
                            setError(submitError.message);
                          } finally {
                            setRetryingSubmissionId(null);
                          }
                        }}
                      >
                        {retryingSubmissionId === submission.id ? "重试中..." : "重试"}
                      </button>
                    </div>
                  </div>
                ))}
                {failedSubmissionTotalPages > 1 ? (
                  <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-4">
                    <Pagination currentPage={failedPage} totalPages={failedSubmissionTotalPages} onPageChange={setFailedPage} />
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyState title="暂无失败提交" description="最近失败的提交会展示在这里，方便管理员排查和重试。" />
            )}
          </section>
          ) : null}
        </div>
      )}
    </div>
  );
}
