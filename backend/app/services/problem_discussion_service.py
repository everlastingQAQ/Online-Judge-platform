"""Business logic for per-problem discussion threads."""

from __future__ import annotations

from datetime import datetime

from fastapi import HTTPException, status
from sqlalchemy import case, desc, func, select
from sqlalchemy.orm import Session, selectinload

from app.core.roles import is_admin_user
from app.models.problem import Problem
from app.models.problem_discussion_comment import ProblemDiscussionComment
from app.models.problem_discussion_comment_like import ProblemDiscussionCommentLike
from app.models.user import User
from app.schemas.discussion import (
    DiscussionAuthorRead,
    DiscussionCommentPage,
    DiscussionCommentRead,
    DiscussionProblemListItem,
    DiscussionProblemListPage,
)


def _is_admin(user: User | None) -> bool:
    return is_admin_user(user)


def _can_manage_comment(comment: ProblemDiscussionComment, current_user: User | None) -> bool:
    if current_user is None:
        return False
    return is_admin_user(current_user) or current_user.id == comment.user_id


def _normalize_visible_content(comment: ProblemDiscussionComment) -> str:
    if comment.is_deleted:
        return "该评论已删除。"
    return comment.content


def _trim_excerpt(value: str, limit: int = 90) -> str:
    normalized = " ".join(str(value or "").replace("\r", " ").replace("\n", " ").split())
    if len(normalized) <= limit:
        return normalized
    return f"{normalized[: limit - 1]}…"


def _visible_replies(comment: ProblemDiscussionComment, *, include_hidden: bool) -> list[ProblemDiscussionComment]:
    replies = sorted(comment.replies, key=lambda item: item.created_at)
    if include_hidden:
        return replies
    return [reply for reply in replies if not reply.is_hidden]


def _serialize_comment(
    comment: ProblemDiscussionComment,
    current_user: User | None,
    *,
    include_hidden: bool,
) -> DiscussionCommentRead:
    replies = _visible_replies(comment, include_hidden=include_hidden)
    reply_items = [_serialize_comment(reply, current_user, include_hidden=include_hidden) for reply in replies]
    can_manage = _can_manage_comment(comment, current_user)
    can_moderate = _is_admin(current_user)
    is_liked = bool(current_user and any(like.user_id == current_user.id for like in comment.likes))
    return DiscussionCommentRead(
        id=comment.id,
        problem_id=comment.problem_id,
        parent_id=comment.parent_id,
        content=_normalize_visible_content(comment),
        is_hidden=comment.is_hidden,
        is_deleted=comment.is_deleted,
        is_pinned=comment.is_pinned,
        created_at=comment.created_at,
        updated_at=comment.updated_at,
        is_edited=comment.updated_at > comment.created_at,
        like_count=len(comment.likes),
        reply_count=len(replies),
        is_liked=is_liked,
        author=DiscussionAuthorRead.model_validate(comment.author),
        can_reply=not comment.is_deleted and current_user is not None,
        can_edit=not comment.is_deleted and can_manage,
        can_delete=can_manage,
        can_hide=can_moderate and not comment.is_hidden,
        can_unhide=can_moderate and comment.is_hidden,
        can_like=current_user is not None and not comment.is_deleted,
        can_pin=can_moderate and not comment.is_pinned,
        can_unpin=can_moderate and comment.is_pinned,
        replies=reply_items,
    )


def get_problem_discussion_comment(db: Session, *, problem_id: int, comment_id: int) -> ProblemDiscussionComment:
    comment = db.scalar(
        select(ProblemDiscussionComment)
        .where(
            ProblemDiscussionComment.problem_id == problem_id,
            ProblemDiscussionComment.id == comment_id,
        )
        .options(
            selectinload(ProblemDiscussionComment.author),
            selectinload(ProblemDiscussionComment.likes),
            selectinload(ProblemDiscussionComment.replies).selectinload(ProblemDiscussionComment.author),
            selectinload(ProblemDiscussionComment.replies).selectinload(ProblemDiscussionComment.likes),
        )
    )
    if comment is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="讨论评论不存在")
    return comment


def _build_root_comment_order(sort: str):
    reply_count_subquery = (
        select(
            ProblemDiscussionComment.parent_id.label("parent_id"),
            func.count(ProblemDiscussionComment.id).label("reply_count"),
        )
        .group_by(ProblemDiscussionComment.parent_id)
        .subquery()
    )
    like_count_subquery = (
        select(
            ProblemDiscussionCommentLike.comment_id.label("comment_id"),
            func.count(ProblemDiscussionCommentLike.id).label("like_count"),
        )
        .group_by(ProblemDiscussionCommentLike.comment_id)
        .subquery()
    )

    query = (
        select(ProblemDiscussionComment.id)
        .outerjoin(reply_count_subquery, reply_count_subquery.c.parent_id == ProblemDiscussionComment.id)
        .outerjoin(like_count_subquery, like_count_subquery.c.comment_id == ProblemDiscussionComment.id)
    )

    if sort == "oldest":
        ordering = [ProblemDiscussionComment.is_pinned.desc(), ProblemDiscussionComment.created_at.asc()]
    elif sort == "hot":
        ordering = [
            ProblemDiscussionComment.is_pinned.desc(),
            desc(func.coalesce(like_count_subquery.c.like_count, 0)),
            desc(func.coalesce(reply_count_subquery.c.reply_count, 0)),
            ProblemDiscussionComment.updated_at.desc(),
            ProblemDiscussionComment.created_at.desc(),
        ]
    else:
        ordering = [ProblemDiscussionComment.is_pinned.desc(), ProblemDiscussionComment.created_at.desc()]
    return query, ordering


def list_problem_discussion_comments(
    db: Session,
    *,
    problem: Problem,
    current_user: User | None,
    page: int,
    page_size: int,
    sort: str = "latest",
) -> DiscussionCommentPage:
    include_hidden = _is_admin(current_user)
    filters = [
        ProblemDiscussionComment.problem_id == problem.id,
        ProblemDiscussionComment.parent_id.is_(None),
    ]
    if not include_hidden:
        filters.append(ProblemDiscussionComment.is_hidden.is_(False))

    total = db.scalar(select(func.count(ProblemDiscussionComment.id)).where(*filters)) or 0
    total_pages = max(1, (total + page_size - 1) // page_size)

    query, ordering = _build_root_comment_order(sort)
    ordered_ids = list(
        db.scalars(
            query.where(*filters)
            .order_by(*ordering)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )

    if not ordered_ids:
        items: list[DiscussionCommentRead] = []
    else:
        comments = list(
            db.scalars(
                select(ProblemDiscussionComment)
                .where(ProblemDiscussionComment.id.in_(ordered_ids))
                .options(
                    selectinload(ProblemDiscussionComment.author),
                    selectinload(ProblemDiscussionComment.likes),
                    selectinload(ProblemDiscussionComment.replies).selectinload(ProblemDiscussionComment.author),
                    selectinload(ProblemDiscussionComment.replies).selectinload(ProblemDiscussionComment.likes),
                )
            )
        )
        comment_map = {comment.id: comment for comment in comments}
        items = [
            _serialize_comment(comment_map[comment_id], current_user, include_hidden=include_hidden)
            for comment_id in ordered_ids
            if comment_id in comment_map
        ]

    return DiscussionCommentPage(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


def create_problem_discussion_comment(
    db: Session,
    *,
    problem: Problem,
    current_user: User,
    content: str,
    parent_id: int | None = None,
) -> DiscussionCommentRead:
    normalized_parent_id = None
    if parent_id is not None:
        parent = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=parent_id)
        normalized_parent_id = parent.parent_id or parent.id

    comment = ProblemDiscussionComment(
        problem_id=problem.id,
        user_id=current_user.id,
        parent_id=normalized_parent_id,
        content=content.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment.id)
    return _serialize_comment(comment, current_user, include_hidden=_is_admin(current_user))


def update_problem_discussion_comment(
    db: Session,
    *,
    problem: Problem,
    comment_id: int,
    content: str,
    current_user: User,
) -> DiscussionCommentRead:
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment_id)
    if not _can_manage_comment(comment, current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权编辑这条评论")
    if comment.is_deleted:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="已删除评论无法编辑")

    comment.content = content.strip()
    db.add(comment)
    db.commit()
    db.refresh(comment)
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment.id)
    return _serialize_comment(comment, current_user, include_hidden=_is_admin(current_user))


def delete_problem_discussion_comment(
    db: Session,
    *,
    problem: Problem,
    comment_id: int,
    current_user: User,
) -> None:
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment_id)
    if not _can_manage_comment(comment, current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权删除这条评论")

    comment.content = ""
    comment.is_deleted = True
    db.add(comment)
    db.commit()


def set_problem_discussion_comment_hidden_state(
    db: Session,
    *,
    problem: Problem,
    comment_id: int,
    current_user: User,
    is_hidden: bool,
) -> DiscussionCommentRead:
    if not _is_admin(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有管理员可以隐藏评论")

    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment_id)
    comment.is_hidden = is_hidden
    db.add(comment)
    db.commit()
    db.refresh(comment)
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment.id)
    return _serialize_comment(comment, current_user, include_hidden=True)


def set_problem_discussion_comment_pinned_state(
    db: Session,
    *,
    problem: Problem,
    comment_id: int,
    current_user: User,
    is_pinned: bool,
) -> DiscussionCommentRead:
    if not _is_admin(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="只有管理员可以置顶评论")

    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment_id)
    comment.is_pinned = is_pinned
    db.add(comment)
    db.commit()
    db.refresh(comment)
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment.id)
    return _serialize_comment(comment, current_user, include_hidden=True)


def set_problem_discussion_comment_like_state(
    db: Session,
    *,
    problem: Problem,
    comment_id: int,
    current_user: User,
    is_liked: bool,
) -> DiscussionCommentRead:
    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment_id)
    existing = db.scalar(
        select(ProblemDiscussionCommentLike).where(
            ProblemDiscussionCommentLike.comment_id == comment.id,
            ProblemDiscussionCommentLike.user_id == current_user.id,
        )
    )
    if is_liked and existing is None:
        db.add(ProblemDiscussionCommentLike(comment_id=comment.id, user_id=current_user.id))
        db.commit()
    elif not is_liked and existing is not None:
        db.delete(existing)
        db.commit()

    comment = get_problem_discussion_comment(db, problem_id=problem.id, comment_id=comment.id)
    return _serialize_comment(comment, current_user, include_hidden=_is_admin(current_user))


def list_problem_discussion_overview(
    db: Session,
    *,
    page: int,
    page_size: int,
    query: str | None = None,
) -> DiscussionProblemListPage:
    root_count_subquery = (
        select(
            ProblemDiscussionComment.problem_id.label("problem_id"),
            func.count(ProblemDiscussionComment.id).label("root_count"),
        )
        .where(ProblemDiscussionComment.parent_id.is_(None))
        .group_by(ProblemDiscussionComment.problem_id)
        .subquery()
    )
    total_count_subquery = (
        select(
            ProblemDiscussionComment.problem_id.label("problem_id"),
            func.count(ProblemDiscussionComment.id).label("total_count"),
            func.max(ProblemDiscussionComment.updated_at).label("last_activity_at"),
            func.sum(case((ProblemDiscussionComment.is_pinned.is_(True), 1), else_=0)).label("pinned_count"),
        )
        .group_by(ProblemDiscussionComment.problem_id)
        .subquery()
    )
    like_count_subquery = (
        select(
            ProblemDiscussionComment.problem_id.label("problem_id"),
            func.count(ProblemDiscussionCommentLike.id).label("like_count"),
        )
        .join(ProblemDiscussionCommentLike, ProblemDiscussionCommentLike.comment_id == ProblemDiscussionComment.id)
        .group_by(ProblemDiscussionComment.problem_id)
        .subquery()
    )
    latest_comment_subquery = (
        select(
            ProblemDiscussionComment.problem_id.label("problem_id"),
            func.max(ProblemDiscussionComment.updated_at).label("latest_updated_at"),
        )
        .group_by(ProblemDiscussionComment.problem_id)
        .subquery()
    )

    base_query = (
        select(
            Problem.id,
            Problem.title,
            Problem.slug,
            Problem.domjudge_problem_id,
            root_count_subquery.c.root_count,
            total_count_subquery.c.total_count,
            total_count_subquery.c.pinned_count,
            total_count_subquery.c.last_activity_at,
            func.coalesce(like_count_subquery.c.like_count, 0).label("like_count"),
            ProblemDiscussionComment.content.label("latest_content"),
        )
        .join(root_count_subquery, root_count_subquery.c.problem_id == Problem.id)
        .join(total_count_subquery, total_count_subquery.c.problem_id == Problem.id)
        .outerjoin(like_count_subquery, like_count_subquery.c.problem_id == Problem.id)
        .outerjoin(latest_comment_subquery, latest_comment_subquery.c.problem_id == Problem.id)
        .outerjoin(
            ProblemDiscussionComment,
            (ProblemDiscussionComment.problem_id == Problem.id)
            & (ProblemDiscussionComment.updated_at == latest_comment_subquery.c.latest_updated_at),
        )
    )
    if query:
        keyword = f"%{query.strip()}%"
        base_query = base_query.where((Problem.title.ilike(keyword)) | (Problem.slug.ilike(keyword)))

    total = db.scalar(select(func.count()).select_from(base_query.subquery())) or 0
    total_pages = max(1, (total + page_size - 1) // page_size)
    rows = db.execute(
        base_query.order_by(
            desc(total_count_subquery.c.pinned_count),
            desc(total_count_subquery.c.last_activity_at),
            desc(root_count_subquery.c.root_count),
        )
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()

    items = [
        DiscussionProblemListItem(
            problem_id=row.id,
            problem_title=row.title,
            problem_slug=row.slug,
            problem_public_id=row.domjudge_problem_id or row.slug or str(row.id),
            root_comment_count=row.root_count or 0,
            total_comment_count=row.total_count or 0,
            pinned_comment_count=row.pinned_count or 0,
            like_count=row.like_count or 0,
            last_activity_at=row.last_activity_at,
            latest_comment_excerpt=_trim_excerpt(row.latest_content or ""),
        )
        for row in rows
    ]

    return DiscussionProblemListPage(
        items=items,
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )
