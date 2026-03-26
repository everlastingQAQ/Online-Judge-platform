import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";

import { EmptyState } from "../components/ui/EmptyState";
import { useActionFeedback } from "../components/ui/ActionFeedbackProvider";
import { PageHeader } from "../components/ui/PageHeader";
import { RenderedMarkdownBlock } from "../components/content/RenderedMarkdownBlock";
import { useAuth } from "../hooks/useAuth";
import {
  createBlogComment,
  deleteBlogComment,
  deleteBlogPost,
  fetchBlogDetail,
  hideBlogComment,
  likeBlogPost,
  pinBlogPost,
  unlikeBlogPost,
  unhideBlogComment,
  unpinBlogPost,
  updateBlogComment,
} from "../services/blogs";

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

function HeartIcon({ filled = false }) {
  return (
    <svg viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 20.5s-6.75-4.35-9-8.27C1.26 9.17 3.1 5.75 6.76 5.75c2.08 0 3.58 1.18 4.24 2.44.66-1.26 2.16-2.44 4.24-2.44 3.66 0 5.5 3.42 3.76 6.48-2.25 3.92-9 8.27-9 8.27Z" />
    </svg>
  );
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M8 4h8" />
      <path d="m9 4 1.4 6.2-3.9 3.3h10.9l-3.9-3.3L15 4" />
      <path d="M12 13.5V20" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 20h4.5L19 9.5 14.5 5 4 15.5V20Z" />
      <path d="m12.8 6.7 4.5 4.5" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M7 7l1 12h8l1-12" />
      <path d="M10 11v5" />
      <path d="M14 11v5" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M10 6 4 12l6 6" />
      <path d="M5 12h15" />
    </svg>
  );
}

function BlogActionButton({ onClick, title, icon, type = "button", active = false, danger = false }) {
  return (
    <button
      className={[
        "blog-action-button",
        active ? "blog-action-button-active" : "",
        danger ? "blog-action-button-danger" : "",
      ].join(" ")}
      type={type}
      onClick={onClick}
      title={title}
      aria-label={title}
    >
      <span className="blog-action-icon" aria-hidden="true">{icon}</span>
    </button>
  );
}

function BlogActionLink({ to, title, icon }) {
  return (
    <Link className="blog-action-button" to={to} title={title} aria-label={title}>
      <span className="blog-action-icon" aria-hidden="true">{icon}</span>
    </Link>
  );
}

export function BlogDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showFeedback } = useActionFeedback();
  const { isAuthenticated } = useAuth();
  const [post, setPost] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [commentContent, setCommentContent] = useState("");
  const [editingCommentId, setEditingCommentId] = useState(null);
  const [editingCommentContent, setEditingCommentContent] = useState("");

  async function loadPost() {
    try {
      const data = await fetchBlogDetail(id);
      setPost(data);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    loadPost();
  }, [id]);

  async function handleLikeToggle() {
    try {
      const data = post.is_liked ? await unlikeBlogPost(post.id) : await likeBlogPost(post.id);
      setPost(data);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handlePinToggle() {
    try {
      const data = post.is_pinned ? await unpinBlogPost(post.id) : await pinBlogPost(post.id);
      setPost(data);
      showFeedback(post.is_pinned ? "博客已取消置顶。" : "博客已置顶。", { tone: "success" });
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleDeletePost() {
    if (!window.confirm("确定删除这篇博客吗？")) {
      return;
    }
    try {
      await deleteBlogPost(post.id);
      showFeedback("博客已删除。", { tone: "success" });
      navigate("/blogs");
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleCreateComment(event) {
    event.preventDefault();
    try {
      const data = await createBlogComment(post.id, { content: commentContent.trim() });
      setPost(data);
      setCommentContent("");
      showFeedback("评论已发布。", { tone: "success" });
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleSaveComment(commentId) {
    try {
      const data = await updateBlogComment(post.id, commentId, { content: editingCommentContent.trim() });
      setPost(data);
      setEditingCommentId(null);
      setEditingCommentContent("");
      showFeedback("评论已更新。", { tone: "success" });
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleDeleteComment(commentId) {
    try {
      const data = await deleteBlogComment(post.id, commentId);
      setPost(data);
      showFeedback("评论已删除。", { tone: "success" });
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleHideComment(commentId, shouldHide) {
    try {
      const data = shouldHide ? await hideBlogComment(post.id, commentId) : await unhideBlogComment(post.id, commentId);
      setPost(data);
      showFeedback(shouldHide ? "评论已隐藏。" : "评论已恢复显示。", { tone: "success" });
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">博客详情加载中...</div>;
  }

  if (error) {
    return <EmptyState title="博客详情加载失败" description={error} action={<Link className="ghost-button" to="/blogs">返回博客列表</Link>} />;
  }

  if (!post) {
    return <EmptyState title="未找到博客" description="这篇博客不存在，或者当前不可见。" />;
  }

  return (
    <div className="grid gap-6">
      <section className="panel p-8">
        <PageHeader
          eyebrow={post.is_pinned ? "Pinned Blog" : "Blog"}
          title={post.title}
          description={`${post.author.username} · ${formatDateTime(post.created_at)} · ${post.like_count} 点赞 · ${post.comment_count} 评论`}
        />

        <RenderedMarkdownBlock content={post.content} />

        <div className="blog-actions-row">
          <BlogActionButton
            type="button"
            onClick={handleLikeToggle}
            title={post.is_liked ? `取消点赞（${post.like_count}）` : `点赞（${post.like_count}）`}
            icon={<HeartIcon filled={post.is_liked} />}
            active={post.is_liked}
          />
          {post.can_pin || post.can_unpin ? (
            <BlogActionButton
              type="button"
              onClick={handlePinToggle}
              title={post.is_pinned ? "取消置顶" : "置顶"}
              icon={<PinIcon />}
              active={post.is_pinned}
            />
          ) : null}
          {post.can_edit ? (
            <BlogActionLink to={`/blogs/${post.id}/edit`} title="编辑" icon={<EditIcon />} />
          ) : null}
          {post.can_delete ? (
            <BlogActionButton type="button" onClick={handleDeletePost} title="删除" icon={<TrashIcon />} danger />
          ) : null}
          <BlogActionLink to="/blogs" title="返回博客列表" icon={<BackIcon />} />
        </div>
      </section>

      <section className="panel p-8">
        <div className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Comments</div>
        {isAuthenticated ? (
          <form className="discussion-composer mb-6" onSubmit={handleCreateComment}>
            <div className="discussion-composer-title">发表评论</div>
            <textarea className="input min-h-32" value={commentContent} onChange={(event) => setCommentContent(event.target.value)} placeholder="写下你的评论" />
            <div className="discussion-composer-footer">
              <span className="text-xs text-[color:var(--theme-text-muted)]">支持基础 Markdown。</span>
              <button className="primary-button" type="submit" disabled={!commentContent.trim()}>
                发布评论
              </button>
            </div>
          </form>
        ) : (
          <div className="discussion-login-hint mb-6">
            登录后可以评论博客。
            <Link className="ghost-button px-4 py-2 text-sm" to="/login" state={{ from: `/blogs/${post.id}` }}>
              去登录
            </Link>
          </div>
        )}

        <div className="grid gap-4">
          {post.comments.length ? post.comments.map((comment) => (
            <article key={comment.id} className="discussion-comment-card">
              <div className="discussion-comment-meta">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="discussion-comment-author">{comment.author.username}</span>
                  <span>{formatDateTime(comment.created_at)}</span>
                  {comment.is_edited ? <span>已编辑</span> : null}
                  {comment.is_hidden ? <span className="discussion-comment-flag">已隐藏</span> : null}
                </div>
                <div className="discussion-comment-actions">
                  {comment.can_edit ? (
                    <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => {
                      setEditingCommentId(comment.id);
                      setEditingCommentContent(comment.content);
                    }}>
                      编辑
                    </button>
                  ) : null}
                  {comment.can_delete ? (
                    <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => handleDeleteComment(comment.id)}>
                      删除
                    </button>
                  ) : null}
                  {comment.can_hide ? (
                    <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => handleHideComment(comment.id, true)}>
                      隐藏
                    </button>
                  ) : null}
                  {comment.can_unhide ? (
                    <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => handleHideComment(comment.id, false)}>
                      取消隐藏
                    </button>
                  ) : null}
                </div>
              </div>
              {editingCommentId === comment.id ? (
                <div className="discussion-composer">
                  <textarea className="input min-h-28" value={editingCommentContent} onChange={(event) => setEditingCommentContent(event.target.value)} />
                  <div className="discussion-composer-footer">
                    <button className="ghost-button px-4 py-2 text-sm" type="button" onClick={() => {
                      setEditingCommentId(null);
                      setEditingCommentContent("");
                    }}>
                      取消
                    </button>
                    <button className="primary-button" type="button" disabled={!editingCommentContent.trim()} onClick={() => handleSaveComment(comment.id)}>
                      保存评论
                    </button>
                  </div>
                </div>
              ) : (
                <RenderedMarkdownBlock content={comment.content} />
              )}
            </article>
          )) : (
            <EmptyState title="还没有评论" description="这篇博客还没有评论。" />
          )}
        </div>
      </section>
    </div>
  );
}
