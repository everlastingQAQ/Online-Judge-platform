"""Add contest participants and freeze time.

Revision ID: 20260324_000005
Revises: 20260323_000004
Create Date: 2026-03-24 12:30:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260324_000005"
down_revision = "20260323_000004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("contests", sa.Column("freeze_time", sa.DateTime(timezone=True), nullable=True))
    op.create_table(
        "contest_participants",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("contest_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["contest_id"], ["contests.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("contest_id", "user_id", name="uq_contest_participant"),
    )
    op.create_index(op.f("ix_contest_participants_contest_id"), "contest_participants", ["contest_id"], unique=False)
    op.create_index(op.f("ix_contest_participants_user_id"), "contest_participants", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_contest_participants_user_id"), table_name="contest_participants")
    op.drop_index(op.f("ix_contest_participants_contest_id"), table_name="contest_participants")
    op.drop_table("contest_participants")
    op.drop_column("contests", "freeze_time")
