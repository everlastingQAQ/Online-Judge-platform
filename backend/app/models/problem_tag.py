"""Problem tag ORM model."""

from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base


class ProblemTag(Base):
    """One normalized problem tag."""

    __tablename__ = "problem_tags"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(50), unique=True, index=True, nullable=False)

    assignments: Mapped[list["ProblemTagAssignment"]] = relationship(
        back_populates="tag",
        cascade="all, delete-orphan",
    )
