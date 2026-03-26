import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { PageHeader } from "../components/ui/PageHeader";
import { fetchAdminContests } from "../services/contests";
import { rejudgeContestSubmissions } from "../services/judge";

export function AdminContestBatchPage() {
  const [contests, setContests] = useState([]);
  const [selectedContestIds, setSelectedContestIds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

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

  const allContestIds = useMemo(() => contests.map((contest) => contest.id), [contests]);
  const isAllSelected = allContestIds.length > 0 && selectedContestIds.length === allContestIds.length;

  function toggleContest(contestId) {
    setSelectedContestIds((current) =>
      current.includes(contestId) ? current.filter((id) => id !== contestId) : [...current, contestId],
    );
  }

  return (
    <div className="grid gap-4">
      <PageHeader
        eyebrow="Admin"
        title="批量处理比赛"
        actions={
          <Link className="ghost-button" to="/admin/contests">
            返回比赛管理
          </Link>
        }
      />

      {message ? <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-200">{message}</div> : null}
      {error ? <div className="rounded-2xl border border-rose-400/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-700 dark:text-rose-100">{error}</div> : null}

      <section className="panel p-6">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <button
            className="ghost-button"
            type="button"
            onClick={() => setSelectedContestIds(isAllSelected ? [] : allContestIds)}
            disabled={!allContestIds.length || isLoading}
          >
            {isAllSelected ? "取消全选" : "全选比赛"}
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={!selectedContestIds.length || isSubmitting || isLoading}
            onClick={async () => {
              setIsSubmitting(true);
              setMessage("");
              setError("");
              try {
                const selectedContests = contests.filter((contest) => selectedContestIds.includes(contest.id));
                const results = [];
                for (const contest of selectedContests) {
                  const result = await rejudgeContestSubmissions(contest.id);
                  results.push({
                    id: contest.id,
                    title: contest.title,
                    queued: result.queued_count,
                    matched: result.matched_count,
                  });
                }
                setMessage(
                  `已批量重判 ${results.length} 场比赛：${results
                    .map((item) => `${item.title}（入队 ${item.queued} / 匹配 ${item.matched}）`)
                    .join("；")}`,
                );
                setSelectedContestIds([]);
              } catch (submitError) {
                setError(submitError.message);
              } finally {
                setIsSubmitting(false);
              }
            }}
          >
            {isSubmitting ? "批量重判中..." : "批量重判已选比赛"}
          </button>
        </div>

        {isLoading ? (
          <div className="p-4 text-sm text-[color:var(--theme-text)]">比赛列表加载中...</div>
        ) : (
          <div className="grid gap-3">
            {contests.map((contest) => (
              <label
                key={contest.id}
                className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-home-secondary-bg)] px-4 py-4"
              >
                <div className="flex items-center gap-4">
                  <input
                    type="checkbox"
                    checked={selectedContestIds.includes(contest.id)}
                    onChange={() => toggleContest(contest.id)}
                  />
                  <div>
                    <div className="font-semibold text-[color:var(--theme-title)]">{contest.title}</div>
                    <div className="mt-1 text-sm text-[color:var(--theme-text-muted)]">/{contest.slug} · {contest.problem_count} 题</div>
                  </div>
                </div>
                <Link className="ghost-button whitespace-nowrap" to={`/admin/contests/${contest.id}`}>
                  查看比赛
                </Link>
              </label>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
