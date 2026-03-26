"""Schemas for problem discussion."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DiscussionAuthorRead(BaseModel):
    """Minimal author summary for discussion comments."""

    id: int
    username: str
    role: str
    is_super_admin: bool = False

    model_config = ConfigDict(from_attributes=True)


class DiscussionCommentCreate(BaseModel):
    """Create one top-level comment or reply."""

    content: str = Field(min_length=1, max_length=8000)
    parent_id: int | None = Field(default=None, ge=1)


class DiscussionCommentUpdate(BaseModel):
    """Edit one existing comment."""

    content: str = Field(min_length=1, max_length=8000)


class DiscussionCommentRead(BaseModel):
    """One discussion comment or reply."""

    id: int
    problem_id: int
    parent_id: int | None = None
    content: str
    is_hidden: bool = False
    is_deleted: bool = False
    is_pinned: bool = False
    created_at: datetime
    updated_at: datetime
    is_edited: bool = False
    like_count: int = 0
    reply_count: int = 0
    is_liked: bool = False
    author: DiscussionAuthorRead
    can_reply: bool = False
    can_edit: bool = False
    can_delete: bool = False
    can_hide: bool = False
    can_unhide: bool = False
    can_like: bool = False
    can_pin: bool = False
    can_unpin: bool = False
    replies: list["DiscussionCommentRead"] = Field(default_factory=list)


class DiscussionCommentPage(BaseModel):
    """Paginated root comment list for one problem."""

    items: list[DiscussionCommentRead] = Field(default_factory=list)
    total: int
    page: int
    page_size: int
    total_pages: int


class DiscussionListSort(str):
    """Problem discussion list sort keys."""


class DiscussionProblemListItem(BaseModel):
    """One problem entry in the global discussion plaza."""

    problem_id: int
    problem_title: str
    problem_slug: str
    problem_public_id: str
    root_comment_count: int = 0
    total_comment_count: int = 0
    pinned_comment_count: int = 0
    like_count: int = 0
    last_activity_at: datetime | None = None
    latest_comment_excerpt: str = ""


class DiscussionProblemListPage(BaseModel):
    """Paginated global problem discussion list."""

    items: list[DiscussionProblemListItem] = Field(default_factory=list)
    total: int
    page: int
    page_size: int
    total_pages: int


DiscussionCommentRead.model_rebuild()
