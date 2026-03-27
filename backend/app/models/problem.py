"""Problem ORM model."""

import json
from datetime import datetime, timezone

from sqlalchemy import BigInteger, DateTime, Integer, String, Text, inspect
from sqlalchemy.orm.attributes import NO_VALUE
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import DifficultyLevel
from app.db.base import Base


class Problem(Base):
    """Problem statement and resource limits."""

    __tablename__ = "problems"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    domjudge_problem_id: Mapped[str] = mapped_column(String(100), nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    input_description: Mapped[str] = mapped_column(Text, nullable=False)
    output_description: Mapped[str] = mapped_column(Text, nullable=False)
    sample_input: Mapped[str] = mapped_column(Text, nullable=False)
    sample_output: Mapped[str] = mapped_column(Text, nullable=False)
    difficulty: Mapped[DifficultyLevel] = mapped_column(String(20), nullable=False)
    tags_raw: Mapped[str] = mapped_column(Text, default="[]", nullable=False)
    source: Mapped[str] = mapped_column(String(200), nullable=True)
    time_limit_ms: Mapped[int] = mapped_column(Integer, nullable=False)
    memory_limit_mb: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    test_cases: Mapped[list["TestCase"]] = relationship(back_populates="problem")
    submissions: Mapped[list["Submission"]] = relationship(back_populates="problem")
    contest_links: Mapped[list["ContestProblem"]] = relationship(
        back_populates="problem",
        cascade="all, delete-orphan",
    )
    discussion_comments: Mapped[list["ProblemDiscussionComment"]] = relationship(
        back_populates="problem",
        cascade="all, delete-orphan",
    )
    tag_links: Mapped[list["ProblemTagAssignment"]] = relationship(
        back_populates="problem",
        cascade="all, delete-orphan",
        order_by="ProblemTagAssignment.sort_order",
    )

    @property
    def public_id(self) -> str:
        """Return the preferred public-facing identifier used in URLs."""
        candidate = (self.domjudge_problem_id or "").strip()
        if candidate:
            return candidate
        return self.slug

    @property
    def tags(self) -> list[str]:
        """Return normalized problem tags."""
        tag_links_attr = inspect(self).attrs.tag_links
        if tag_links_attr.loaded_value is not NO_VALUE:
            return [link.tag.name for link in self.tag_links if link.tag and link.tag.name]

        tag_names = [link.tag.name for link in self.tag_links if link.tag and link.tag.name]
        if tag_names:
            return tag_names
        try:
            parsed = json.loads(self.tags_raw or "[]")
        except json.JSONDecodeError:
            return []
        if not isinstance(parsed, list):
            return []
        return [str(item).strip() for item in parsed if str(item).strip()]
