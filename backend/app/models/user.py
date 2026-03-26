"""User ORM model."""

from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class User(Base):
    """Minimal user table for registration and login."""

    __tablename__ = "users"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)
    email: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    avatar_key: Mapped[str] = mapped_column(String(255), default="Notch", nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="user", nullable=False)
    is_super_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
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

    submissions: Mapped[list["Submission"]] = relationship(back_populates="user")
    contest_participations: Mapped[list["ContestParticipant"]] = relationship(back_populates="user")
    discussion_comments: Mapped[list["ProblemDiscussionComment"]] = relationship(back_populates="author")
    discussion_comment_likes: Mapped[list["ProblemDiscussionCommentLike"]] = relationship(back_populates="user")
    blog_posts: Mapped[list["BlogPost"]] = relationship(back_populates="author")
    blog_post_likes: Mapped[list["BlogPostLike"]] = relationship(back_populates="user")
    blog_comments: Mapped[list["BlogComment"]] = relationship(back_populates="author")
