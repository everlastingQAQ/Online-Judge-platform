import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { fetchProblemDiscussionOverview } from "../services/problems";

const PLAZA_PAGE_SIZE = 20;

function formatDateTime(value) {
  try {
    return new Date(value).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  } catch (_) {
    return "";
  }
}

export function ProblemDiscussionIndexPage() {
  const [page, setPage] = useState(1);
  const [keyword, setKeyword] = useState("");
  const [searchValue, setSearchValue] = useState("");
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadOverview(nextPage = page, nextKeyword = keyword, { showLoading = false } = {}) {
    if (showLoading) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const payload = await fetchProblemDiscussionOverview({
        page: nextPage,
        page_size: PLAZA_PAGE_SIZE,
        q: nextKeyword,
      });
      setData(payload);
      setPage(nextPage);
      setKeyword(nextKeyword);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      if (showLoading) {
        setIsLoading(false);
      } else {
        setIsRefreshing(false);
      }
    }
  }

  useEffect(() => {
    loadOverview(1, "", { showLoading: true });
  }, []);

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">讨论广场加载中...</div>;
  }

  if (error) {
    return <EmptyState title="讨论广场加载失败" description={error} action={<Link className="ghost-button" to="/problems">返回题库</Link>} />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Discussion Plaza"
          title="题目讨论"
          description="浏览当前有讨论的题目，按最近活跃和置顶热度聚合。"
        />

        <form
          className="discussion-plaza-toolbar"
          onSubmit={(event) => {
            event.preventDefault();
            loadOverview(1, searchValue);
          }}
        >
          <input
            className="input"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="按题目标题或 slug 搜索讨论"
          />
          <button className="ghost-button px-5 py-3 text-sm" type="submit" disabled={isRefreshing}>
            搜索
          </button>
        </form>

        <div className="discussion-toolbar">
          <div className="discussion-toolbar-stat">共 {data?.total ?? 0} 个题目讨论串</div>
          <div className="discussion-toolbar-stat">
            第 {data?.page ?? 1} / {data?.total_pages ?? 1} 页
            {isRefreshing ? " · 刷新中..." : ""}
          </div>
        </div>
      </section>

      {data?.items?.length ? (
        <section className="grid gap-4">
          {data.items.map((item) => (
            <Link key={item.problem_id} className="discussion-plaza-card" to={`/problems/${encodeURIComponent(item.problem_public_id)}/discussion`}>
              <div className="discussion-plaza-card-head">
                <div>
                  <div className="discussion-plaza-card-kicker">Problem {item.problem_public_id}</div>
                  <h2 className="discussion-plaza-card-title">{item.problem_title}</h2>
                  <div className="discussion-plaza-card-slug">/{item.problem_slug}</div>
                </div>
                <div className="discussion-plaza-card-badges">
                  {item.pinned_comment_count ? <span className="discussion-comment-flag">置顶 {item.pinned_comment_count}</span> : null}
                  <span className="discussion-comment-flag">主楼 {item.root_comment_count}</span>
                  <span className="discussion-comment-flag">总评论 {item.total_comment_count}</span>
                  <span className="discussion-comment-flag">点赞 {item.like_count}</span>
                </div>
              </div>
              <p className="discussion-plaza-card-excerpt">{item.latest_comment_excerpt || "最近暂无可预览内容。"}</p>
              <div className="discussion-plaza-card-footer">
                <span>最近活跃：{item.last_activity_at ? formatDateTime(item.last_activity_at) : "暂无"}</span>
                <span className="discussion-plaza-card-open">进入讨论 →</span>
              </div>
            </Link>
          ))}
        </section>
      ) : (
        <EmptyState title="还没有讨论" description="当前还没有题目产生讨论，或者搜索结果为空。" />
      )}

      {data?.total_pages > 1 ? (
        <section className="panel flex flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="text-sm text-[color:var(--theme-text-muted)]">
            当前显示第 {data.page} 页，每页 {data.page_size} 个题目
          </div>
          <Pagination
            currentPage={data.page}
            totalPages={data.total_pages}
            onPageChange={(nextPage) => loadOverview(nextPage, keyword)}
            disabled={isRefreshing}
          />
        </section>
      ) : null}
    </div>
  );
}
