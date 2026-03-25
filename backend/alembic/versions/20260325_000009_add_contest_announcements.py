"""add contest announcements

Revision ID: 20260325_000009
Revises: 20260324_000008
Create Date: 2026-03-25 00:09:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260325_000009"
down_revision = "20260324_000008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "contest_announcements",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("contest_id", sa.BigInteger(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["contest_id"], ["contests.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_contest_announcements_contest_id"), "contest_announcements", ["contest_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_contest_announcements_contest_id"), table_name="contest_announcements")
    op.drop_table("contest_announcements")
