"""Problem-tag assignment ORM model."""

from sqlalchemy import BigInteger, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ProblemTagAssignment(Base):
    """Assign one normalized tag to one problem."""

    __tablename__ = "problem_tag_assignments"
    __table_args__ = (UniqueConstraint("problem_id", "tag_id", name="uq_problem_tag_assignments_problem_tag"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    problem_id: Mapped[int] = mapped_column(BigInteger, ForeignKey("problems.id", ondelete="CASCADE"), nullable=False, index=True)
    tag_id: Mapped[int] = mapped_column(Integer, ForeignKey("problem_tags.id", ondelete="CASCADE"), nullable=False, index=True)
    sort_order: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    problem: Mapped["Problem"] = relationship(back_populates="tag_links")
    tag: Mapped["ProblemTag"] = relationship(back_populates="assignments")
