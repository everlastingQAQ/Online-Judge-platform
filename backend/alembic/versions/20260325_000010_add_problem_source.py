"""Add problem source field."""

from alembic import op
import sqlalchemy as sa


revision = "20260325_000010"
down_revision = "20260325_000009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add optional source metadata to problems."""
    op.add_column("problems", sa.Column("source", sa.String(length=200), nullable=True))


def downgrade() -> None:
    """Remove problem source metadata."""
    op.drop_column("problems", "source")
