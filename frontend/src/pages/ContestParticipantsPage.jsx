import { Link, useParams } from "react-router-dom";
import { useEffect, useState } from "react";

import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchContestDetail } from "../services/contests";
import { formatDateTime } from "../utils/format";

export function ContestParticipantsPage() {
  const pageSize = 50;
  const { id } = useParams();
  const [contest, setContest] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;

    async function loadContest() {
      try {
        const detail = await fetchContestDetail(id);
        if (!cancelled) {
          setContest(detail);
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

    loadContest();
    return () => {
      cancelled = true;
    };
  }, [id]);

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">报名名单加载中...</div>;
  }

  if (error) {
    return <EmptyState title="报名名单加载失败" description={error} action={<Link className="ghost-button" to={`/contests/${id}`}>返回比赛</Link>} />;
  }

  if (!contest) {
    return <EmptyState title="未找到比赛" description="该比赛不存在或当前未发布。" />;
  }

  const totalParticipants = contest.participants?.length ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalParticipants / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedParticipants = contest.participants?.slice((safePage - 1) * pageSize, safePage * pageSize) ?? [];

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow={`Contest #${contest.id}`}
          title={`${contest.title} · 报名名单`}
          description={`已报名 ${contest.participant_count} 人`}
          actions={<Link className="ghost-button" to={`/contests/${contest.id}`}>返回比赛</Link>}
        />
      </section>

      <section className="panel p-6">
        {paginatedParticipants.length ? (
          <div className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {paginatedParticipants.map((participant) => (
              <div key={participant.user_id} className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-4 py-4">
                <div className="text-sm font-semibold text-[color:var(--theme-title)]">{participant.username}</div>
                <div className="mt-1 text-xs text-[color:var(--theme-text-muted)]">UID {participant.user_id}</div>
                <div className="mt-3 text-xs text-[color:var(--theme-text-muted)]">报名时间：{formatDateTime(participant.registered_at)}</div>
              </div>
            ))}
          </div>
            {totalPages > 1 ? <Pagination currentPage={safePage} totalPages={totalPages} onPageChange={setPage} /> : null}
          </div>
        ) : (
          <EmptyState title="还没有报名记录" description="当前比赛还没有报名记录。" />
        )}
      </section>
    </div>
  );
}
