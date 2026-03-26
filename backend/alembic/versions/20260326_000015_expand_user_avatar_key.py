"""expand user avatar key

Revision ID: 20260326_000015
Revises: 20260325_000014
Create Date: 2026-03-26 10:45:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "20260326_000015"
down_revision = "20260325_000014"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("users", "avatar_key", existing_type=sa.String(length=32), type_=sa.String(length=255), existing_nullable=False)


def downgrade() -> None:
    op.alter_column("users", "avatar_key", existing_type=sa.String(length=255), type_=sa.String(length=32), existing_nullable=False)
