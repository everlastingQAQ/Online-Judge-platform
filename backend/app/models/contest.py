"""Contest ORM model."""

from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class Contest(Base):
    """Contest entity owned by the local OJ platform."""

    __tablename__ = "contests"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    freeze_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    scoreboard_released_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    contest_problems: Mapped[list["ContestProblem"]] = relationship(
        back_populates="contest",
        cascade="all, delete-orphan",
        order_by="ContestProblem.display_order",
    )
    participants: Mapped[list["ContestParticipant"]] = relationship(
        back_populates="contest",
        cascade="all, delete-orphan",
    )
    submissions: Mapped[list["Submission"]] = relationship(back_populates="contest")
    scoreboard_snapshots: Mapped[list["ContestScoreboardSnapshot"]] = relationship(
        back_populates="contest",
        cascade="all, delete-orphan",
        order_by="ContestScoreboardSnapshot.created_at.desc()",
    )
    announcements: Mapped[list["ContestAnnouncement"]] = relationship(
        back_populates="contest",
        cascade="all, delete-orphan",
        order_by="ContestAnnouncement.created_at.desc()",
    )
