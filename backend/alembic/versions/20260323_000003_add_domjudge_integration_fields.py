"""Add DOMjudge integration fields."""

from alembic import op
import sqlalchemy as sa


revision = "20260323_000003"
down_revision = "20260323_000002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add optional fields used by DOMjudge integration."""
    op.add_column("problems", sa.Column("domjudge_problem_id", sa.String(length=100), nullable=True))
    op.add_column("submissions", sa.Column("external_submission_id", sa.String(length=100), nullable=True))


def downgrade() -> None:
    """Remove DOMjudge integration fields."""
    op.drop_column("submissions", "external_submission_id")
    op.drop_column("problems", "domjudge_problem_id")
