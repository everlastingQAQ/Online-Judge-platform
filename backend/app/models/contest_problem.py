"""Contest-problem association model."""

from sqlalchemy import BigInteger, ForeignKey, Integer, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ContestProblem(Base):
    """Ordered problem membership inside one contest."""

    __tablename__ = "contest_problems"
    __table_args__ = (
        UniqueConstraint("contest_id", "problem_id", name="uq_contest_problem"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    contest_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("contests.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    problem_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("problems.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    display_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    contest: Mapped["Contest"] = relationship(back_populates="contest_problems")
    problem: Mapped["Problem"] = relationship(back_populates="contest_links")
