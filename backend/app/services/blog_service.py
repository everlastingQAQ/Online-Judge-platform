"""Business logic for blogs."""

from __future__ import annotations

from fastapi import HTTPException, status
from sqlalchemy import case, desc, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.roles import is_admin_user
from app.models.blog_comment import BlogComment
from app.models.blog_post import BlogPost
from app.models.blog_post_like import BlogPostLike
from app.models.user import User
from app.schemas.blog import BlogCommentRead, BlogPostListItem, BlogPostListPage, BlogPostRead
from app.schemas.discussion import DiscussionAuthorRead


def _is_admin(user: User | None) -> bool:
    return is_admin_user(user)


def _trim_excerpt(value: str, limit: int = 180) -> str:
    normalized = str(value or "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return ""

    lines = [line.strip() for line in normalized.split("\n")]
    compact = "\n".join(lines)
    while "\n\n\n" in compact:
        compact = compact.replace("\n\n\n", "\n\n")

    if len(compact) <= limit:
        return compact

    trimmed = compact[: limit - 1].rstrip()
    last_break = max(trimmed.rfind("\n\n"), trimmed.rfind("\n"))
    if last_break >= max(0, limit // 3):
        trimmed = trimmed[:last_break].rstrip()
    return f"{trimmed}…"


def _serialize_comment(comment: BlogComment, current_user: User | None, *, include_hidden: bool) -> BlogCommentRead:
    can_manage = bool(current_user and (current_user.id == comment.user_id or is_admin_user(current_user)))
    return BlogCommentRead(
        id=comment.id,
        post_id=comment.post_id,
        content="该评论已删除。" if comment.is_deleted else comment.content,
        is_hidden=comment.is_hidden,
        is_deleted=comment.is_deleted,
        created_at=comment.created_at,
        updated_at=comment.updated_at,
        is_edited=comment.updated_at > comment.created_at,
        author=DiscussionAuthorRead.model_validate(comment.author),
        can_edit=not comment.is_deleted and can_manage,
        can_delete=can_manage,
        can_hide=_is_admin(current_user) and not comment.is_hidden,
        can_unhide=_is_admin(current_user) and comment.is_hidden,
    )


def _serialize_post(post: BlogPost, current_user: User | None, *, include_hidden_comments: bool) -> BlogPostListItem:
    visible_comments = post.comments if include_hidden_comments else [item for item in post.comments if not item.is_hidden]
    is_liked = bool(current_user and any(like.user_id == current_user.id for like in post.likes))
    can_manage = bool(current_user and (current_user.id == post.user_id or is_admin_user(current_user)))
    return BlogPostListItem(
        id=post.id,
        title=post.title,
        excerpt=_trim_excerpt(post.content),
        is_pinned=post.is_pinned,
        is_hidden=post.is_hidden,
        created_at=post.created_at,
        updated_at=post.updated_at,
        like_count=len(post.likes),
        comment_count=len(visible_comments),
        is_liked=is_liked,
        can_edit=can_manage,
        can_delete=can_manage,
        can_pin=_is_admin(current_user) and not post.is_pinned,
        can_unpin=_is_admin(current_user) and post.is_pinned,
        author=DiscussionAuthorRead.model_validate(post.author),
    )


def _load_post(db: Session, post_id: int) -> BlogPost | None:
    return db.scalar(
        select(BlogPost)
        .where(BlogPost.id == post_id)
        .options(
            selectinload(BlogPost.author),
            selectinload(BlogPost.likes),
            selectinload(BlogPost.comments).selectinload(BlogComment.author),
        )
    )


def get_blog_post(db: Session, post_id: int, current_user: User | None = None) -> BlogPostRead:
    post = _load_post(db, post_id)
    if post is None or (post.is_hidden and not _is_admin(current_user)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客不存在")
    include_hidden_comments = _is_admin(current_user)
    list_item = _serialize_post(post, current_user, include_hidden_comments=include_hidden_comments)
    comments = [
        _serialize_comment(comment, current_user, include_hidden=include_hidden_comments)
        for comment in sorted(post.comments, key=lambda item: item.created_at)
        if include_hidden_comments or not comment.is_hidden
    ]
    return BlogPostRead(**list_item.model_dump(), content=post.content, comments=comments)


def list_blog_posts(
    db: Session,
    *,
    current_user: User | None,
    page: int,
    page_size: int,
    sort: str,
    query: str | None = None,
    author_id: int | None = None,
) -> BlogPostListPage:
    include_hidden = _is_admin(current_user)
    like_count_subquery = (
        select(BlogPostLike.post_id.label("post_id"), func.count(BlogPostLike.id).label("like_count"))
        .group_by(BlogPostLike.post_id)
        .subquery()
    )
    comment_count_subquery = (
        select(BlogComment.post_id.label("post_id"), func.count(BlogComment.id).label("comment_count"))
        .where(BlogComment.is_hidden.is_(False))
        .group_by(BlogComment.post_id)
        .subquery()
    )

    filters = []
    if not include_hidden:
        filters.append(BlogPost.is_hidden.is_(False))
    if query:
        keyword = f"%{query.strip()}%"
        filters.append(BlogPost.title.ilike(keyword))
    if author_id is not None:
        filters.append(BlogPost.user_id == author_id)

    total = db.scalar(select(func.count(BlogPost.id)).where(*filters)) or 0
    total_pages = max(1, (total + page_size - 1) // page_size)

    ordering = [BlogPost.is_pinned.desc()]
    if sort == "hot":
        ordering.extend([
            desc(func.coalesce(like_count_subquery.c.like_count, 0)),
            desc(func.coalesce(comment_count_subquery.c.comment_count, 0)),
            BlogPost.updated_at.desc(),
        ])
    elif sort == "oldest":
        ordering.append(BlogPost.created_at.asc())
    else:
        ordering.append(BlogPost.created_at.desc())

    post_ids = list(
        db.scalars(
            select(BlogPost.id)
            .outerjoin(like_count_subquery, like_count_subquery.c.post_id == BlogPost.id)
            .outerjoin(comment_count_subquery, comment_count_subquery.c.post_id == BlogPost.id)
            .where(*filters)
            .order_by(*ordering)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    if not post_ids:
        return BlogPostListPage(items=[], total=total, page=page, page_size=page_size, total_pages=total_pages)

    posts = list(
        db.scalars(
            select(BlogPost)
            .where(BlogPost.id.in_(post_ids))
            .options(
                selectinload(BlogPost.author),
                selectinload(BlogPost.likes),
                selectinload(BlogPost.comments).selectinload(BlogComment.author),
            )
        )
    )
    post_map = {post.id: post for post in posts}
    items = [
        _serialize_post(post_map[post_id], current_user, include_hidden_comments=include_hidden)
        for post_id in post_ids
        if post_id in post_map
    ]
    return BlogPostListPage(items=items, total=total, page=page, page_size=page_size, total_pages=total_pages)


def create_blog_post(db: Session, *, current_user: User, title: str, content: str) -> BlogPostRead:
    post = BlogPost(user_id=current_user.id, title=title.strip(), content=content.strip())
    db.add(post)
    db.commit()
    db.refresh(post)
    return get_blog_post(db, post.id, current_user)


def update_blog_post(db: Session, *, post_id: int, current_user: User, title: str, content: str) -> BlogPostRead:
    post = db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客不存在")
    if current_user.id != post.user_id and not is_admin_user(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权编辑这篇博客")
    post.title = title.strip()
    post.content = content.strip()
    db.add(post)
    db.commit()
    return get_blog_post(db, post.id, current_user)


def delete_blog_post(db: Session, *, post_id: int, current_user: User) -> None:
    post = db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客不存在")
    if current_user.id != post.user_id and not is_admin_user(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权删除这篇博客")
    db.delete(post)
    db.commit()


def set_blog_post_like_state(db: Session, *, post_id: int, current_user: User, is_liked: bool) -> BlogPostRead:
    post = db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客不存在")
    existing = db.scalar(
        select(BlogPostLike).where(BlogPostLike.post_id == post_id, BlogPostLike.user_id == current_user.id)
    )
    if is_liked and existing is None:
        db.add(BlogPostLike(post_id=post_id, user_id=current_user.id))
        db.commit()
    elif not is_liked and existing is not None:
        db.delete(existing)
        db.commit()
    return get_blog_post(db, post_id, current_user)


def set_blog_post_pinned_state(db: Session, *, post_id: int, current_user: User, is_pinned: bool) -> BlogPostRead:
    if not _is_admin(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有管理员可以置顶博客")
    post = db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客不存在")
    post.is_pinned = is_pinned
    db.add(post)
    db.commit()
    return get_blog_post(db, post_id, current_user)


def create_blog_comment(db: Session, *, post_id: int, current_user: User, content: str) -> BlogPostRead:
    post = db.get(BlogPost, post_id)
    if post is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客不存在")
    db.add(BlogComment(post_id=post_id, user_id=current_user.id, content=content.strip()))
    db.commit()
    return get_blog_post(db, post_id, current_user)


def update_blog_comment(db: Session, *, post_id: int, comment_id: int, current_user: User, content: str) -> BlogPostRead:
    comment = db.get(BlogComment, comment_id)
    if comment is None or comment.post_id != post_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客评论不存在")
    if current_user.id != comment.user_id and not is_admin_user(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权编辑这条评论")
    if comment.is_deleted:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="已删除评论无法编辑")
    comment.content = content.strip()
    db.add(comment)
    db.commit()
    return get_blog_post(db, post_id, current_user)


def delete_blog_comment(db: Session, *, post_id: int, comment_id: int, current_user: User) -> BlogPostRead:
    comment = db.get(BlogComment, comment_id)
    if comment is None or comment.post_id != post_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客评论不存在")
    if current_user.id != comment.user_id and not is_admin_user(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权删除这条评论")
    comment.content = ""
    comment.is_deleted = True
    db.add(comment)
    db.commit()
    return get_blog_post(db, post_id, current_user)


def set_blog_comment_hidden_state(db: Session, *, post_id: int, comment_id: int, current_user: User, is_hidden: bool) -> BlogPostRead:
    if not _is_admin(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有管理员可以隐藏博客评论")
    comment = db.get(BlogComment, comment_id)
    if comment is None or comment.post_id != post_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="博客评论不存在")
    comment.is_hidden = is_hidden
    db.add(comment)
    db.commit()
    return get_blog_post(db, post_id, current_user)
