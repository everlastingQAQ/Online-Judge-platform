"""Add scoreboard release timestamp for contests.

Revision ID: 20260324_000006
Revises: 20260324_000005
Create Date: 2026-03-24
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "20260324_000006"
down_revision: Union[str, None] = "20260324_000005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("contests", sa.Column("scoreboard_released_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("contests", "scoreboard_released_at")
