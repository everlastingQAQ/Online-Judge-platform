"""Add tags_raw to problems.

Revision ID: 20260324_000008
Revises: 20260324_000007
Create Date: 2026-03-24 16:10:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260324_000008"
down_revision = "20260324_000007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "problems",
        sa.Column("tags_raw", sa.Text(), nullable=False, server_default="[]"),
    )


def downgrade() -> None:
    op.drop_column("problems", "tags_raw")
