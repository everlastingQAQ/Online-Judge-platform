"""Schemas for blog posts and comments."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.discussion import DiscussionAuthorRead


class BlogPostCreate(BaseModel):
    """Create one blog post."""

    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=20000)


class BlogPostUpdate(BaseModel):
    """Edit one blog post."""

    title: str = Field(min_length=1, max_length=200)
    content: str = Field(min_length=1, max_length=20000)


class BlogCommentCreate(BaseModel):
    """Create one blog comment."""

    content: str = Field(min_length=1, max_length=8000)


class BlogCommentUpdate(BaseModel):
    """Edit one blog comment."""

    content: str = Field(min_length=1, max_length=8000)


class BlogCommentRead(BaseModel):
    """One blog comment."""

    id: int
    post_id: int
    content: str
    is_hidden: bool = False
    is_deleted: bool = False
    created_at: datetime
    updated_at: datetime
    is_edited: bool = False
    author: DiscussionAuthorRead
    can_edit: bool = False
    can_delete: bool = False
    can_hide: bool = False
    can_unhide: bool = False


class BlogPostListItem(BaseModel):
    """One blog card for the list page."""

    id: int
    title: str
    excerpt: str
    is_pinned: bool = False
    is_hidden: bool = False
    created_at: datetime
    updated_at: datetime
    like_count: int = 0
    comment_count: int = 0
    is_liked: bool = False
    can_edit: bool = False
    can_delete: bool = False
    can_pin: bool = False
    can_unpin: bool = False
    author: DiscussionAuthorRead


class BlogPostRead(BlogPostListItem):
    """Full blog detail payload."""

    content: str
    comments: list[BlogCommentRead] = Field(default_factory=list)


class BlogPostListPage(BaseModel):
    """Paginated blog list response."""

    items: list[BlogPostListItem] = Field(default_factory=list)
    total: int
    page: int
    page_size: int
    total_pages: int

