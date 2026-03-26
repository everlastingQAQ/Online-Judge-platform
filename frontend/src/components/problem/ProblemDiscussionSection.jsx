import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { RenderedMarkdownBlock } from "../content/RenderedMarkdownBlock";
import { EmptyState } from "../ui/EmptyState";
import { useActionFeedback } from "../ui/ActionFeedbackProvider";
import { Pagination } from "../ui/Pagination";
import { useAuth } from "../../hooks/useAuth";
import { formatRoleLabel, isAdminRole } from "../../utils/roles";
import {
  createProblemDiscussionComment,
  deleteProblemDiscussionComment,
  fetchProblemDiscussion,
  hideProblemDiscussionComment,
  likeProblemDiscussionComment,
  pinProblemDiscussionComment,
  unlikeProblemDiscussionComment,
  unhideProblemDiscussionComment,
  unpinProblemDiscussionComment,
  updateProblemDiscussionComment,
} from "../../services/problems";

const DISCUSSION_PAGE_SIZE = 20;
const discussionSortOptions = [
  { value: "latest", label: "最新" },
  { value: "hot", label: "热门" },
  { value: "oldest", label: "最早" },
];

function formatCommentTime(value) {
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

function DiscussionComposer({
  value,
  onChange,
  onSubmit,
  isSubmitting,
  title,
  placeholder,
  submitLabel,
  cancelAction = null,
}) {
  return (
    <form
      className="discussion-composer"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="discussion-composer-title">{title}</div>
      <textarea
        className="input min-h-36"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      <div className="discussion-composer-footer">
        <div className="flex flex-wrap gap-3">
          {cancelAction}
          <button className="primary-button" type="submit" disabled={isSubmitting || !value.trim()}>
            {isSubmitting ? "处理中..." : submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}

function DiscussionCommentCard({
  comment,
  depth = 0,
  activeReplyId,
  replyContent,
  onReplyChange,
  onReplyToggle,
  onReplySubmit,
  replySubmittingId,
  editingId,
  editContent,
  onEditChange,
  onEditToggle,
  onEditSubmit,
  editSubmittingId,
  onDelete,
  onHideToggle,
  onLikeToggle,
  onPinToggle,
}) {
  const isReplying = activeReplyId === comment.id;
  const isEditing = editingId === comment.id;
  const canReplyHere = depth === 0 && comment.can_reply;
  const authorLabel = isAdminRole(comment.author.role)
    ? `${comment.author.username} · ${formatRoleLabel(comment.author.role, comment.author.is_super_admin)}`
    : comment.author.username;

  return (
    <article className={depth === 0 ? "discussion-comment-card" : "discussion-comment-reply"}>
      <div className="discussion-comment-meta">
        <div className="flex flex-wrap items-center gap-2">
          <span className="discussion-comment-author">{authorLabel}</span>
          <span>{formatCommentTime(comment.created_at)}</span>
          {comment.is_edited ? <span>已编辑</span> : null}
          {comment.is_hidden ? <span className="discussion-comment-flag">已隐藏</span> : null}
          {comment.is_deleted ? <span className="discussion-comment-flag">已删除</span> : null}
        </div>
        <div className="discussion-comment-actions">
          {canReplyHere ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onReplyToggle(comment.id)}>
              {isReplying ? "取消回复" : "回复"}
            </button>
          ) : null}
          {comment.can_like ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onLikeToggle(comment.id, !comment.is_liked)}>
              {comment.is_liked ? `取消点赞 ${comment.like_count}` : `点赞 ${comment.like_count}`}
            </button>
          ) : (
            <span className="discussion-comment-like-count">点赞 {comment.like_count}</span>
          )}
          {comment.can_edit ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onEditToggle(comment.id, comment.content)}>
              {isEditing ? "取消编辑" : "编辑"}
            </button>
          ) : null}
          {comment.can_delete ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onDelete(comment.id)}>
              删除
            </button>
          ) : null}
          {comment.can_hide ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onHideToggle(comment.id, true)}>
              隐藏
            </button>
          ) : null}
          {comment.can_unhide ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onHideToggle(comment.id, false)}>
              取消隐藏
            </button>
          ) : null}
          {comment.can_pin ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onPinToggle(comment.id, true)}>
              置顶
            </button>
          ) : null}
          {comment.can_unpin ? (
            <button className="ghost-button px-3 py-2 text-xs" type="button" onClick={() => onPinToggle(comment.id, false)}>
              取消置顶
            </button>
          ) : null}
        </div>
      </div>

      {isEditing ? (
        <DiscussionComposer
          title="编辑评论"
          value={editContent}
          onChange={onEditChange}
          onSubmit={() => onEditSubmit(comment.id)}
          isSubmitting={editSubmittingId === comment.id}
          placeholder=""
          submitLabel="保存修改"
          cancelAction={
            <button className="ghost-button px-4 py-2 text-sm" type="button" onClick={() => onEditToggle(null, "")}>
              取消
            </button>
          }
        />
      ) : (
        <RenderedMarkdownBlock content={comment.content} />
      )}

      {isReplying ? (
        <DiscussionComposer
          title={`回复 ${comment.author.username}`}
          value={replyContent}
          onChange={onReplyChange}
          onSubmit={() => onReplySubmit(comment.id)}
          isSubmitting={replySubmittingId === comment.id}
          placeholder=""
          submitLabel="发布回复"
          cancelAction={
            <button className="ghost-button px-4 py-2 text-sm" type="button" onClick={() => onReplyToggle(null)}>
              取消
            </button>
          }
        />
      ) : null}

      {comment.replies?.length ? (
        <div className="discussion-replies">
          {comment.replies.map((reply) => (
            <DiscussionCommentCard
              key={reply.id}
              comment={reply}
              depth={depth + 1}
              activeReplyId={activeReplyId}
              replyContent={replyContent}
              onReplyChange={onReplyChange}
              onReplyToggle={onReplyToggle}
              onReplySubmit={onReplySubmit}
              replySubmittingId={replySubmittingId}
              editingId={editingId}
              editContent={editContent}
              onEditChange={onEditChange}
              onEditToggle={onEditToggle}
              onEditSubmit={onEditSubmit}
              editSubmittingId={editSubmittingId}
              onDelete={onDelete}
              onHideToggle={onHideToggle}
              onLikeToggle={onLikeToggle}
              onPinToggle={onPinToggle}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function ProblemDiscussionSection({
  problemRef,
  loginPath,
  standalone = false,
  isVisible = true,
  onToggleVisibility = null,
}) {
  const navigate = useNavigate();
  const { showFeedback } = useActionFeedback();
  const { isAuthenticated } = useAuth();
  const [discussionPage, setDiscussionPage] = useState(null);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState("latest");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [composerContent, setComposerContent] = useState("");
  const [replyingToId, setReplyingToId] = useState(null);
  const [replyContent, setReplyContent] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [postingState, setPostingState] = useState("");
  const [postingTargetId, setPostingTargetId] = useState(null);

  async function loadDiscussion(targetPage = page, targetSort = sort, { showLoading = false } = {}) {
    if (!problemRef) {
      return;
    }

    if (showLoading) {
      setIsLoading(true);
    } else {
      setIsRefreshing(true);
    }

    try {
      const discussionPayload = await fetchProblemDiscussion(problemRef, {
        page: targetPage,
        page_size: DISCUSSION_PAGE_SIZE,
        sort: targetSort,
      });
      setDiscussionPage(discussionPayload);
      setPage(targetPage);
      setSort(targetSort);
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
    setReplyingToId(null);
    setReplyContent("");
    setEditingId(null);
    setEditContent("");
    setComposerContent("");
    setDiscussionPage(null);
    setPage(1);
    setSort("latest");
    setError("");
    if (isVisible) {
      loadDiscussion(1, "latest", { showLoading: true });
    } else {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [problemRef]);

  useEffect(() => {
    if (!isVisible || !problemRef || discussionPage) {
      return;
    }
    loadDiscussion(1, "latest", { showLoading: true });
  }, [discussionPage, isVisible, problemRef]);

  if (!isVisible) {
    return (
      <section className="panel p-8" id="problem-discussion">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Discussion</div>
            <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">题目讨论</h2>
          </div>
          <button className="ghost-button" type="button" onClick={() => onToggleVisibility?.(true)}>
            显示讨论
          </button>
        </div>
      </section>
    );
  }

  async function handleCreateComment() {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: loginPath } });
      return;
    }

    setPostingState("root");
    try {
      await createProblemDiscussionComment(problemRef, { content: composerContent.trim() });
      setComposerContent("");
      showFeedback("评论已发布。", { tone: "success" });
      await loadDiscussion(1);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    } finally {
      setPostingState("");
    }
  }

  async function handleReplySubmit(parentId) {
    if (!replyContent.trim()) {
      return;
    }
    setPostingTargetId(parentId);
    setPostingState("reply");
    try {
      await createProblemDiscussionComment(problemRef, { content: replyContent.trim(), parent_id: parentId });
      setReplyingToId(null);
      setReplyContent("");
      showFeedback("回复已发布。", { tone: "success" });
      await loadDiscussion(page);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    } finally {
      setPostingState("");
      setPostingTargetId(null);
    }
  }

  async function handleEditSubmit(commentId) {
    if (!editContent.trim()) {
      return;
    }
    setPostingTargetId(commentId);
    setPostingState("edit");
    try {
      await updateProblemDiscussionComment(problemRef, commentId, { content: editContent.trim() });
      setEditingId(null);
      setEditContent("");
      showFeedback("评论已更新。", { tone: "success" });
      await loadDiscussion(page);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    } finally {
      setPostingState("");
      setPostingTargetId(null);
    }
  }

  async function handleDelete(commentId) {
    if (!window.confirm("确定删除这条评论吗？")) {
      return;
    }
    try {
      await deleteProblemDiscussionComment(problemRef, commentId);
      showFeedback("评论已删除。", { tone: "success" });
      await loadDiscussion(page);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleHideToggle(commentId, shouldHide) {
    try {
      if (shouldHide) {
        await hideProblemDiscussionComment(problemRef, commentId);
        showFeedback("评论已隐藏。", { tone: "success" });
      } else {
        await unhideProblemDiscussionComment(problemRef, commentId);
        showFeedback("评论已恢复显示。", { tone: "success" });
      }
      await loadDiscussion(page);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handleLikeToggle(commentId, shouldLike) {
    if (!isAuthenticated) {
      navigate("/login", { state: { from: loginPath } });
      return;
    }
    try {
      if (shouldLike) {
        await likeProblemDiscussionComment(problemRef, commentId);
      } else {
        await unlikeProblemDiscussionComment(problemRef, commentId);
      }
      await loadDiscussion(page, sort);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  async function handlePinToggle(commentId, shouldPin) {
    try {
      if (shouldPin) {
        await pinProblemDiscussionComment(problemRef, commentId);
        showFeedback("评论已置顶。", { tone: "success" });
      } else {
        await unpinProblemDiscussionComment(problemRef, commentId);
        showFeedback("评论已取消置顶。", { tone: "success" });
      }
      await loadDiscussion(page, sort);
    } catch (requestError) {
      showFeedback(requestError.message, { tone: "error" });
    }
  }

  if (isLoading) {
    return <div className="panel p-8 text-sm text-[color:var(--theme-text)]">讨论区加载中...</div>;
  }

  if (error) {
    return <EmptyState title="讨论区加载失败" description={error} />;
  }

  if (!discussionPage) {
    return <EmptyState title="未找到讨论区" description="讨论区尚未初始化。" />;
  }

  return (
    <section className="panel p-8" id="problem-discussion">
      <div className="grid gap-6">
        <div className="mb-2 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-[color:var(--theme-accent-soft)]">Discussion</div>
            <h2 className="mt-2 text-2xl font-semibold text-[color:var(--theme-title)]">题目讨论</h2>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="discussion-toolbar-stat">
              共 {discussionPage.total} 条主楼
              {isRefreshing ? " · 刷新中..." : ""}
            </div>
            {!standalone && onToggleVisibility ? (
              <button className="ghost-button" type="button" onClick={() => onToggleVisibility(false)}>
                收起讨论
              </button>
            ) : null}
          </div>
        </div>

        <div className="discussion-toolbar">
          <div className="discussion-toolbar-stat">
            第 {discussionPage.page} / {discussionPage.total_pages} 页
          </div>
          <div className="discussion-sort-tabs">
            {discussionSortOptions.map((option) => (
              <button
                key={option.value}
                className={["discussion-sort-tab", sort === option.value ? "discussion-sort-tab-active" : ""].join(" ")}
                type="button"
                disabled={isRefreshing}
                onClick={() => loadDiscussion(1, option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {discussionPage.items.length ? (
          <div className="grid gap-4">
            {discussionPage.items.map((comment) => (
              <DiscussionCommentCard
                key={comment.id}
                comment={comment}
                activeReplyId={replyingToId}
                replyContent={replyContent}
                onReplyChange={setReplyContent}
                onReplyToggle={(nextId) => {
                  setReplyingToId(nextId);
                  setReplyContent("");
                }}
                onReplySubmit={handleReplySubmit}
                replySubmittingId={postingState === "reply" ? postingTargetId : null}
                editingId={editingId}
                editContent={editContent}
                onEditChange={setEditContent}
                onEditToggle={(nextId, nextContent) => {
                  setEditingId(nextId);
                  setEditContent(nextContent);
                }}
                onEditSubmit={handleEditSubmit}
                editSubmittingId={postingState === "edit" ? postingTargetId : null}
                onDelete={handleDelete}
                onHideToggle={handleHideToggle}
                onLikeToggle={handleLikeToggle}
                onPinToggle={handlePinToggle}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-soft)] px-6 py-8">
            <div className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--theme-accent-soft)]">State</div>
            <h3 className="mt-3 text-2xl font-semibold text-[color:var(--theme-title)]">还没有讨论</h3>
          </div>
        )}

        {discussionPage.total_pages > 1 ? (
          <div className={standalone ? "panel px-6 py-5" : "rounded-3xl border border-[color:var(--theme-panel-border)] bg-[color:var(--theme-panel-bg)] px-6 py-5"}>
            <Pagination
              currentPage={discussionPage.page}
              totalPages={discussionPage.total_pages}
              onPageChange={loadDiscussion}
              disabled={isRefreshing}
            />
          </div>
        ) : null}

        {isAuthenticated ? (
          <DiscussionComposer
            title="发布主楼"
            value={composerContent}
            onChange={setComposerContent}
            onSubmit={handleCreateComment}
            isSubmitting={postingState === "root"}
            placeholder=""
            submitLabel="发布评论"
          />
        ) : (
          <div className="discussion-login-hint">
            <Link className="ghost-button px-4 py-2 text-sm" to="/login" state={{ from: loginPath }}>
              去登录
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
