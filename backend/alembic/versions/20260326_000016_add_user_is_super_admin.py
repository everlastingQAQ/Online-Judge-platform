"""add user is_super_admin

Revision ID: 20260326_000016
Revises: 20260326_000015
Create Date: 2026-03-26 14:20:00.000000
"""

from alembic import op
import sqlalchemy as sa


revision = "20260326_000016"
down_revision = "20260326_000015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("is_super_admin", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.execute("UPDATE users SET is_super_admin = true, role = 'admin' WHERE role = 'super_admin'")
    op.alter_column("users", "is_super_admin", server_default=None)


def downgrade() -> None:
    op.execute("UPDATE users SET role = 'super_admin' WHERE role = 'admin' AND is_super_admin = true")
    op.drop_column("users", "is_super_admin")
