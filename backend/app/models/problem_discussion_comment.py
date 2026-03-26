"""Problem discussion comment ORM model."""

from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, ForeignKey, Integer, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ProblemDiscussionComment(Base):
    """One discussion comment or reply attached to a problem."""

    __tablename__ = "problem_discussion_comments"

    id: Mapped[int] = mapped_column(BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True)
    problem_id: Mapped[int] = mapped_column(ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    parent_id: Mapped[int] = mapped_column(
        ForeignKey("problem_discussion_comments.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False, default="")
    is_hidden: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_deleted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    problem: Mapped["Problem"] = relationship(back_populates="discussion_comments")
    author: Mapped["User"] = relationship(back_populates="discussion_comments")
    parent: Mapped["ProblemDiscussionComment"] = relationship(
        back_populates="replies",
        remote_side="ProblemDiscussionComment.id",
    )
    replies: Mapped[list["ProblemDiscussionComment"]] = relationship(
        back_populates="parent",
        cascade="all, delete-orphan",
        order_by="ProblemDiscussionComment.created_at",
    )
    likes: Mapped[list["ProblemDiscussionCommentLike"]] = relationship(
        back_populates="comment",
        cascade="all, delete-orphan",
    )
