"""Problem discussion comment like ORM model."""

from datetime import datetime, timezone

from sqlalchemy import BigInteger, DateTime, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ProblemDiscussionCommentLike(Base):
    """One user like on one problem discussion comment."""

    __tablename__ = "problem_discussion_comment_likes"
    __table_args__ = (UniqueConstraint("comment_id", "user_id", name="uq_problem_discussion_comment_like"),)

    id: Mapped[int] = mapped_column(BigInteger().with_variant(Integer, "sqlite"), primary_key=True, autoincrement=True)
    comment_id: Mapped[int] = mapped_column(
        ForeignKey("problem_discussion_comments.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    comment: Mapped["ProblemDiscussionComment"] = relationship(back_populates="likes")
    user: Mapped["User"] = relationship(back_populates="discussion_comment_likes")
