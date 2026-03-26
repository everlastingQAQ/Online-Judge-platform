"""Problem discussion endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_current_user, get_db, get_optional_current_user
from app.models.user import User
from app.schemas.discussion import (
    DiscussionCommentCreate,
    DiscussionCommentPage,
    DiscussionCommentRead,
    DiscussionCommentUpdate,
    DiscussionProblemListPage,
)
from app.schemas.user import UserActionMessage
from app.services.problem_discussion_service import (
    create_problem_discussion_comment,
    delete_problem_discussion_comment,
    list_problem_discussion_overview,
    list_problem_discussion_comments,
    set_problem_discussion_comment_like_state,
    set_problem_discussion_comment_pinned_state,
    set_problem_discussion_comment_hidden_state,
    update_problem_discussion_comment,
)
from app.services.problem_service import get_problem_by_public_ref

overview_router = APIRouter(prefix="/problem-discussions", tags=["problem-discussion"])
router = APIRouter(prefix="/problems/{problem_ref}/discussion", tags=["problem-discussion"])


@overview_router.get("", response_model=DiscussionProblemListPage)
def read_problem_discussion_overview(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    q: str | None = Query(default=None, min_length=1),
    db: Session = Depends(get_db),
) -> DiscussionProblemListPage:
    """Return the global problem discussion plaza."""
    return list_problem_discussion_overview(db, page=page, page_size=page_size, query=q)


@router.get("", response_model=DiscussionCommentPage)
def read_problem_discussion(
    problem_ref: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    sort: str = Query(default="latest", pattern="^(latest|oldest|hot)$"),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> DiscussionCommentPage:
    """Return paginated problem discussion comments."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return list_problem_discussion_comments(
        db,
        problem=problem,
        current_user=current_user,
        page=page,
        page_size=page_size,
        sort=sort,
    )


@router.post("/comments", response_model=DiscussionCommentRead)
def create_problem_comment(
    problem_ref: str,
    payload: DiscussionCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DiscussionCommentRead:
    """Create one root comment or reply for a problem."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return create_problem_discussion_comment(
        db,
        problem=problem,
        current_user=current_user,
        content=payload.content,
        parent_id=payload.parent_id,
    )


@router.patch("/comments/{comment_id}", response_model=DiscussionCommentRead)
def update_problem_comment(
    problem_ref: str,
    comment_id: int,
    payload: DiscussionCommentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DiscussionCommentRead:
    """Edit one existing discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return update_problem_discussion_comment(
        db,
        problem=problem,
        comment_id=comment_id,
        content=payload.content,
        current_user=current_user,
    )


@router.delete("/comments/{comment_id}", response_model=UserActionMessage)
def delete_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserActionMessage:
    """Soft-delete one discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    delete_problem_discussion_comment(db, problem=problem, comment_id=comment_id, current_user=current_user)
    return UserActionMessage(message="评论已删除")


@router.post("/comments/{comment_id}/hide", response_model=DiscussionCommentRead)
def hide_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
    current_user: User = Depends(get_current_user),
) -> DiscussionCommentRead:
    """Hide one discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return set_problem_discussion_comment_hidden_state(
        db,
        problem=problem,
        comment_id=comment_id,
        current_user=current_user,
        is_hidden=True,
    )


@router.post("/comments/{comment_id}/unhide", response_model=DiscussionCommentRead)
def unhide_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_admin_user),
    current_user: User = Depends(get_current_user),
) -> DiscussionCommentRead:
    """Unhide one discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return set_problem_discussion_comment_hidden_state(
        db,
        problem=problem,
        comment_id=comment_id,
        current_user=current_user,
        is_hidden=False,
    )


@router.post("/comments/{comment_id}/like", response_model=DiscussionCommentRead)
def like_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DiscussionCommentRead:
    """Like one problem discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return set_problem_discussion_comment_like_state(
        db,
        problem=problem,
        comment_id=comment_id,
        current_user=current_user,
        is_liked=True,
    )


@router.post("/comments/{comment_id}/unlike", response_model=DiscussionCommentRead)
def unlike_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> DiscussionCommentRead:
    """Remove like from one problem discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return set_problem_discussion_comment_like_state(
        db,
        problem=problem,
        comment_id=comment_id,
        current_user=current_user,
        is_liked=False,
    )


@router.post("/comments/{comment_id}/pin", response_model=DiscussionCommentRead)
def pin_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> DiscussionCommentRead:
    """Pin one problem discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return set_problem_discussion_comment_pinned_state(
        db,
        problem=problem,
        comment_id=comment_id,
        current_user=current_user,
        is_pinned=True,
    )


@router.post("/comments/{comment_id}/unpin", response_model=DiscussionCommentRead)
def unpin_problem_comment(
    problem_ref: str,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> DiscussionCommentRead:
    """Unpin one problem discussion comment."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        from fastapi import HTTPException, status

        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")
    return set_problem_discussion_comment_pinned_state(
        db,
        problem=problem,
        comment_id=comment_id,
        current_user=current_user,
        is_pinned=False,
    )
