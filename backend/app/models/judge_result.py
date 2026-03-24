"""JudgeResult ORM model."""

from sqlalchemy import BigInteger, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.enums import JudgeStatus
from app.db.base import Base


class JudgeResult(Base):
    """Per-testcase result for a submission."""

    __tablename__ = "judge_results"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    submission_id: Mapped[int] = mapped_column(
        BigInteger,
        ForeignKey("submissions.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    testcase_index: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[JudgeStatus] = mapped_column(String(20), nullable=False)
    # Keep annotations non-optional here to avoid SQLAlchemy typing issues on Python 3.14.
    execution_time_ms: Mapped[int] = mapped_column(Integer, nullable=True)
    memory_kb: Mapped[int] = mapped_column(Integer, nullable=True)
    stdout: Mapped[str] = mapped_column(Text, nullable=True)
    stderr: Mapped[str] = mapped_column(Text, nullable=True)

    submission: Mapped["Submission"] = relationship(back_populates="judge_results")
