"""Create historical contest scoreboard snapshots.

Revision ID: 20260324_000007
Revises: 20260324_000006
Create Date: 2026-03-24
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260324_000007"
down_revision: Union[str, None] = "20260324_000006"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "contest_scoreboard_snapshots",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("contest_id", sa.BigInteger(), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["contest_id"], ["contests.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_contest_scoreboard_snapshots_contest_id",
        "contest_scoreboard_snapshots",
        ["contest_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index("ix_contest_scoreboard_snapshots_contest_id", table_name="contest_scoreboard_snapshots")
    op.drop_table("contest_scoreboard_snapshots")
