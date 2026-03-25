"""Submission ORM model."""

from datetime import datetime, timezone

from sqlalchemy import BigInteger, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import JudgeStatus, ProgrammingLanguage
from app.db.base import Base


class Submission(Base):
    """User code submission waiting to be judged."""

    __tablename__ = "submissions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    problem_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("problems.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    contest_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("contests.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    language: Mapped[ProgrammingLanguage] = mapped_column(String(20), nullable=False)
    source_code: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[JudgeStatus] = mapped_column(String(20), default=JudgeStatus.PENDING, nullable=False)
    external_submission_id: Mapped[str] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    user: Mapped["User"] = relationship(back_populates="submissions")
    problem: Mapped["Problem"] = relationship(back_populates="submissions")
    contest: Mapped["Contest"] = relationship(back_populates="submissions")
    judge_results: Mapped[list["JudgeResult"]] = relationship(
        back_populates="submission",
        order_by="JudgeResult.testcase_index",
    )

    @property
    def problem_title(self) -> str | None:
        """Expose the related problem title for response schemas."""
        return self.problem.title if self.problem is not None else None

    @property
    def problem_slug(self) -> str | None:
        """Expose the related problem slug for response schemas."""
        return self.problem.slug if self.problem is not None else None

    @property
    def problem_public_id(self) -> str | None:
        """Expose the preferred public-facing problem identifier for links."""
        return self.problem.public_id if self.problem is not None else None

    @property
    def contest_title(self) -> str | None:
        """Expose the related contest title for response schemas."""
        return self.contest.title if self.contest is not None else None

    @property
    def author_username(self) -> str | None:
        """Expose the related author username for list views."""
        return self.user.username if self.user is not None else None

    @property
    def max_execution_time_ms(self) -> int | None:
        """Expose the slowest testcase runtime for list/detail views."""
        values = [item.execution_time_ms for item in self.judge_results if item.execution_time_ms is not None]
        return max(values) if values else None

    @property
    def max_memory_kb(self) -> int | None:
        """Expose the peak testcase memory usage for list/detail views."""
        values = [item.memory_kb for item in self.judge_results if item.memory_kb is not None]
        return max(values) if values else None
