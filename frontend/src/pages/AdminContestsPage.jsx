import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { PageHeader } from "../components/ui/PageHeader";
import { bulkDeleteAdminContests, deleteAdminContest, fetchAdminContests } from "../services/contests";
import { rejudgeContestSubmissions } from "../services/judge";
import { formatContestStatus, formatDateTime } from "../utils/format";

export function AdminContestsPage() {
  const [contests, setContests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [selectedContestIds, setSelectedContestIds] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function loadContests() {
      try {
        const data = await fetchAdminContests();
        if (!cancelled) {
          setContests(data);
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

    loadContests();
    return () => {
      cancelled = true;
    };
  }, []);

  const isAllSelected =
    contests.length > 0 && contests.every((contest) => selectedContestIds.includes(contest.id));

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="比赛管理"
        description="比赛元数据、起止时间和题目编排由本地 OJ 管理，DOMjudge 不承担比赛前台业务。"
        actions={
          <div className="flex gap-3">
            <Link className="primary-button" to="/admin/contests/new">
              新建比赛
            </Link>
          </div>
        }
      />

      {isLoading ? (
        <div className="panel p-8 text-sm text-[color:var(--theme-text)]">比赛管理数据加载中...</div>
      ) : error ? (
        <EmptyState title="比赛管理列表加载失败" description={error} />
      ) : contests.length === 0 ? (
        <EmptyState title="还没有比赛" description="先创建第一场比赛。" action={<Link className="primary-button" to="/admin/contests/new">创建比赛</Link>} />
      ) : (
        <div className="panel p-4">
          {message ? <div className="mb-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
          {error ? <div className="mb-3 rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-4 py-3 text-sm text-[color:var(--theme-text)]">
            <div>共 {contests.length} 场比赛</div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                className="ghost-button"
                type="button"
                onClick={() => setSelectedContestIds(isAllSelected ? [] : contests.map((contest) => contest.id))}
                disabled={!contests.length}
              >
                {isAllSelected ? "取消全选" : "全选比赛"}
              </button>
              <button
                className="ghost-button border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                type="button"
                disabled={!selectedContestIds.length}
                onClick={async () => {
                  const confirmed = window.confirm(`确认删除已选中的 ${selectedContestIds.length} 场比赛吗？`);
                  if (!confirmed) {
                    return;
                  }
                  try {
                    const result = await bulkDeleteAdminContests(selectedContestIds);
                    setContests((current) => current.filter((item) => !result.deleted_ids.includes(item.id)));
                    setSelectedContestIds([]);
                    setMessage(`已批量删除 ${result.deleted_count} 场比赛。`);
                    setError("");
                  } catch (submitError) {
                    setError(submitError.message);
                  }
                }}
              >
                批量删除
              </button>
            </div>
          </div>
          <div className="mb-3 grid grid-cols-[56px_1.1fr_0.8fr_0.7fr_0.8fr_1.6fr] gap-4 px-5 py-3 text-xs font-semibold uppercase tracking-[0.24em] text-[color:var(--theme-muted)]">
            <span>选择</span>
            <span>比赛</span>
            <span>状态</span>
            <span>题目数</span>
            <span>开始时间</span>
            <span className="text-right">操作</span>
          </div>

          <div className="grid gap-3">
            {contests.map((contest) => (
              <div
                key={contest.id}
                className="grid grid-cols-[56px_1.1fr_0.8fr_0.7fr_0.8fr_1.6fr] items-center gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-5 py-4"
              >
                <label className="flex items-center justify-center">
                  <input
                    className="admin-selection-checkbox"
                    type="checkbox"
                    checked={selectedContestIds.includes(contest.id)}
                    onChange={(event) => {
                      setSelectedContestIds((current) =>
                        event.target.checked ? [...current, contest.id] : current.filter((id) => id !== contest.id),
                      );
                    }}
                  />
                </label>
                <div>
                  <div className="text-sm font-semibold text-[color:var(--theme-title)]">{contest.title}</div>
                  <div className="mt-1 text-xs text-[color:var(--theme-muted)]">/{contest.slug}</div>
                </div>
                <div className="text-sm text-[color:var(--theme-text)]">{formatContestStatus(contest.start_time, contest.end_time)}</div>
                <div className="text-sm text-[color:var(--theme-text)]">{contest.problem_count}</div>
                <div className="text-sm text-[color:var(--theme-text)]">{formatDateTime(contest.start_time)}</div>
                <div className="flex flex-wrap justify-end gap-3">
                  <button
                    className="ghost-button whitespace-nowrap"
                    onClick={async () => {
                      const confirmed = window.confirm(`确认重判比赛「${contest.title}」的全部已完成提交吗？`);
                      if (!confirmed) {
                        return;
                      }
                      try {
                        const result = await rejudgeContestSubmissions(contest.id);
                        setMessage(`比赛 #${contest.id} 已加入重判：匹配 ${result.matched_count} 条，入队 ${result.queued_count} 条。`);
                        setError("");
                      } catch (submitError) {
                        setError(submitError.message);
                      }
                    }}
                    type="button"
                  >
                    重判
                  </button>
                  <Link className="ghost-button whitespace-nowrap" to={`/admin/contests/${contest.id}`}>
                    编辑
                  </Link>
                  <button
                    className="ghost-button whitespace-nowrap border-rose-400/30 text-rose-700 hover:bg-rose-500/10 dark:text-rose-200"
                    onClick={async () => {
                      const confirmed = window.confirm(`确认删除比赛「${contest.title}」吗？`);
                      if (!confirmed) {
                        return;
                      }
                      try {
                        await deleteAdminContest(contest.id);
                        setContests((current) => current.filter((item) => item.id !== contest.id));
                        setMessage(`比赛 #${contest.id} 已删除。`);
                      } catch (submitError) {
                        setError(submitError.message);
                      }
                    }}
                    type="button"
                  >
                    删除
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
