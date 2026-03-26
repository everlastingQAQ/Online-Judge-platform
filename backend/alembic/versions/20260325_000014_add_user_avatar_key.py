"""add user avatar key

Revision ID: 20260325_000014
Revises: 20260325_000013
Create Date: 2026-03-25 23:40:00
"""

from alembic import op
import sqlalchemy as sa


revision = "20260325_000014"
down_revision = "20260325_000013"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_key", sa.String(length=32), nullable=True))
    op.execute("UPDATE users SET avatar_key = 'aurora' WHERE avatar_key IS NULL")
    op.alter_column("users", "avatar_key", existing_type=sa.String(length=32), nullable=False)


def downgrade() -> None:
    op.drop_column("users", "avatar_key")
