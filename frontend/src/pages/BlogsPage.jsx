import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { RenderedMarkdownBlock } from "../components/content/RenderedMarkdownBlock";
import { EmptyState } from "../components/ui/EmptyState";
import { Pagination } from "../components/ui/Pagination";
import { PageHeader } from "../components/ui/PageHeader";
import { useAuth } from "../hooks/useAuth";
import { fetchBlogs } from "../services/blogs";

const blogSortOptions = [
  { value: "latest", label: "最新" },
  { value: "hot", label: "热门" },
  { value: "oldest", label: "最早" },
];

function formatDateTime(value) {
  try {
    return new Date(value).toLocaleString("zh-CN", {
      year: "numeric",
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

export function BlogsPage() {
  const { user, isAuthenticated } = useAuth();
  const [searchParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("latest");
  const [mineOnly, setMineOnly] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [searchValue, setSearchValue] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");

  async function loadBlogs(nextPage = page, nextSort = sort, nextMineOnly = mineOnly, nextKeyword = keyword, { showLoading = false } = {}) {
    if (showLoading) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }
    try {
      const payload = await fetchBlogs({
        page: nextPage,
        page_size: 12,
        sort: nextSort,
        q: nextKeyword,
        author_id: nextMineOnly && user ? user.id : undefined,
      });
      setData(payload);
      setPage(nextPage);
      setSort(nextSort);
      setMineOnly(nextMineOnly);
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
    const nextMineOnly = searchParams.get("mine") === "1" && Boolean(user);
    setSearchValue(searchParams.get("q") ?? "");
    loadBlogs(1, "latest", nextMineOnly, searchParams.get("q") ?? "", { showLoading: true });
  }, [searchParams, user?.id]);

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">博客加载中...</div>;
  }

  if (error) {
    return <EmptyState title="博客加载失败" description={error} />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow="Blogs"
          title="博客"
          description="像 CF 一样的博客内容流。支持发文、点赞、评论和管理员置顶。"
          actions={
            isAuthenticated ? (
              <Link className="primary-button" to="/blogs/new">
                写博客
              </Link>
            ) : null
          }
        />

        <form
          className="discussion-plaza-toolbar"
          onSubmit={(event) => {
            event.preventDefault();
            loadBlogs(1, sort, mineOnly, searchValue);
          }}
        >
          <input
            className="input"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            placeholder="按标题搜索博客"
          />
          <button className="ghost-button px-5 py-3 text-sm" type="submit" disabled={isRefreshing}>
            搜索
          </button>
        </form>

        <div className="discussion-toolbar">
          <div className="discussion-sort-tabs">
            {blogSortOptions.map((option) => (
              <button
                key={option.value}
                className={["discussion-sort-tab", sort === option.value ? "discussion-sort-tab-active" : ""].join(" ")}
                type="button"
                onClick={() => loadBlogs(1, option.value, mineOnly, keyword)}
              >
                {option.label}
              </button>
            ))}
            {isAuthenticated ? (
              <button
                className={["discussion-sort-tab", mineOnly ? "discussion-sort-tab-active" : ""].join(" ")}
                type="button"
                onClick={() => loadBlogs(1, sort, !mineOnly, keyword)}
              >
                {mineOnly ? "全部作者" : "只看我的"}
              </button>
            ) : null}
          </div>
          <div className="discussion-toolbar-stat">
            共 {data?.total ?? 0} 篇
            {isRefreshing ? " · 刷新中..." : ""}
          </div>
        </div>
      </section>

      {data?.items?.length ? (
        <section className="grid gap-4">
          {data.items.map((item) => (
            <article key={item.id} className="discussion-plaza-card">
              <div className="discussion-plaza-card-head">
                <div>
                  <div className="discussion-plaza-card-kicker">
                    {item.is_pinned ? "Pinned Blog" : "Blog"}
                  </div>
                  <h2 className="discussion-plaza-card-title">
                    <Link to={`/blogs/${item.id}`}>{item.title}</Link>
                  </h2>
                  <div className="discussion-plaza-card-slug">
                    {item.author.username} · {formatDateTime(item.created_at)}
                  </div>
                </div>
                <div className="discussion-plaza-card-badges">
                  {item.is_pinned ? <span className="discussion-comment-flag">置顶</span> : null}
                  <span className="discussion-comment-flag">点赞 {item.like_count}</span>
                  <span className="discussion-comment-flag">评论 {item.comment_count}</span>
                </div>
              </div>
              <RenderedMarkdownBlock content={item.excerpt} className="discussion-plaza-card-excerpt" />
              <div className="discussion-plaza-card-footer">
                <span>最近更新：{formatDateTime(item.updated_at)}</span>
                <Link className="discussion-plaza-card-open" to={`/blogs/${item.id}`}>
                  阅读全文 →
                </Link>
              </div>
            </article>
          ))}
        </section>
      ) : (
        <EmptyState title="还没有博客" description="当前没有符合条件的博客文章。" />
      )}

      {data?.total_pages > 1 ? (
        <section className="panel flex flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div className="text-sm text-[color:var(--theme-text-muted)]">
            第 {data.page} / {data.total_pages} 页
          </div>
          <Pagination currentPage={data.page} totalPages={data.total_pages} onPageChange={(nextPage) => loadBlogs(nextPage, sort, mineOnly, keyword)} />
        </section>
      ) : null}
    </div>
  );
}
