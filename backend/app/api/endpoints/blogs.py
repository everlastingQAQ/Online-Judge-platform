"""Blog endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_current_user, get_db, get_optional_current_user
from app.models.user import User
from app.schemas.blog import BlogCommentCreate, BlogCommentUpdate, BlogPostCreate, BlogPostListPage, BlogPostRead, BlogPostUpdate
from app.schemas.user import UserActionMessage
from app.services.blog_service import (
    create_blog_comment,
    create_blog_post,
    delete_blog_comment,
    delete_blog_post,
    get_blog_post,
    list_blog_posts,
    set_blog_comment_hidden_state,
    set_blog_post_like_state,
    set_blog_post_pinned_state,
    update_blog_comment,
    update_blog_post,
)

router = APIRouter(prefix="/blogs", tags=["blogs"])


@router.get("", response_model=BlogPostListPage)
def read_blogs(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=48),
    sort: str = Query(default="latest", pattern="^(latest|oldest|hot)$"),
    q: str | None = Query(default=None, min_length=1),
    author_id: int | None = Query(default=None, ge=1),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> BlogPostListPage:
    """Return the blog list page."""
    return list_blog_posts(db, current_user=current_user, page=page, page_size=page_size, sort=sort, query=q, author_id=author_id)


@router.post("", response_model=BlogPostRead)
def create_blog(
    payload: BlogPostCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BlogPostRead:
    """Create one blog post."""
    return create_blog_post(db, current_user=current_user, title=payload.title, content=payload.content)


@router.get("/{post_id}", response_model=BlogPostRead)
def read_blog(post_id: int, db: Session = Depends(get_db), current_user: User | None = Depends(get_optional_current_user)) -> BlogPostRead:
    """Return one full blog post."""
    return get_blog_post(db, post_id, current_user)


@router.patch("/{post_id}", response_model=BlogPostRead)
def update_blog(
    post_id: int,
    payload: BlogPostUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BlogPostRead:
    """Edit one blog post."""
    return update_blog_post(db, post_id=post_id, current_user=current_user, title=payload.title, content=payload.content)


@router.delete("/{post_id}", response_model=UserActionMessage)
def remove_blog(
    post_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> UserActionMessage:
    """Delete one blog post."""
    delete_blog_post(db, post_id=post_id, current_user=current_user)
    return UserActionMessage(message="博客已删除")


@router.post("/{post_id}/like", response_model=BlogPostRead)
def like_blog(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> BlogPostRead:
    """Like one blog post."""
    return set_blog_post_like_state(db, post_id=post_id, current_user=current_user, is_liked=True)


@router.post("/{post_id}/unlike", response_model=BlogPostRead)
def unlike_blog(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_user)) -> BlogPostRead:
    """Unlike one blog post."""
    return set_blog_post_like_state(db, post_id=post_id, current_user=current_user, is_liked=False)


@router.post("/{post_id}/pin", response_model=BlogPostRead)
def pin_blog(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_admin_user)) -> BlogPostRead:
    """Pin one blog post."""
    return set_blog_post_pinned_state(db, post_id=post_id, current_user=current_user, is_pinned=True)


@router.post("/{post_id}/unpin", response_model=BlogPostRead)
def unpin_blog(post_id: int, db: Session = Depends(get_db), current_user: User = Depends(get_current_admin_user)) -> BlogPostRead:
    """Unpin one blog post."""
    return set_blog_post_pinned_state(db, post_id=post_id, current_user=current_user, is_pinned=False)


@router.post("/{post_id}/comments", response_model=BlogPostRead)
def create_blog_comment_endpoint(
    post_id: int,
    payload: BlogCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BlogPostRead:
    """Create one blog comment."""
    return create_blog_comment(db, post_id=post_id, current_user=current_user, content=payload.content)


@router.patch("/{post_id}/comments/{comment_id}", response_model=BlogPostRead)
def update_blog_comment_endpoint(
    post_id: int,
    comment_id: int,
    payload: BlogCommentUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BlogPostRead:
    """Edit one blog comment."""
    return update_blog_comment(db, post_id=post_id, comment_id=comment_id, current_user=current_user, content=payload.content)


@router.delete("/{post_id}/comments/{comment_id}", response_model=BlogPostRead)
def delete_blog_comment_endpoint(
    post_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> BlogPostRead:
    """Delete one blog comment."""
    return delete_blog_comment(db, post_id=post_id, comment_id=comment_id, current_user=current_user)


@router.post("/{post_id}/comments/{comment_id}/hide", response_model=BlogPostRead)
def hide_blog_comment(
    post_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> BlogPostRead:
    """Hide one blog comment."""
    return set_blog_comment_hidden_state(db, post_id=post_id, comment_id=comment_id, current_user=current_user, is_hidden=True)


@router.post("/{post_id}/comments/{comment_id}/unhide", response_model=BlogPostRead)
def unhide_blog_comment(
    post_id: int,
    comment_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_admin_user),
) -> BlogPostRead:
    """Unhide one blog comment."""
    return set_blog_comment_hidden_state(db, post_id=post_id, comment_id=comment_id, current_user=current_user, is_hidden=False)
