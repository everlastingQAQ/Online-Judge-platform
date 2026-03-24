"""Create contests tables and link submissions to contests."""

from alembic import op
import sqlalchemy as sa


revision = "20260323_000004"
down_revision = "20260323_000003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Create contests, contest-problem relations and contest submissions."""
    op.create_table(
        "contests",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("start_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_time", sa.DateTime(timezone=True), nullable=False),
        sa.Column("is_published", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_contests_slug", "contests", ["slug"], unique=True)

    op.create_table(
        "contest_problems",
        sa.Column("id", sa.BigInteger(), primary_key=True, autoincrement=True),
        sa.Column("contest_id", sa.BigInteger(), nullable=False),
        sa.Column("problem_id", sa.BigInteger(), nullable=False),
        sa.Column("display_order", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.ForeignKeyConstraint(["contest_id"], ["contests.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["problem_id"], ["problems.id"], ondelete="CASCADE"),
        sa.UniqueConstraint("contest_id", "problem_id", name="uq_contest_problem"),
    )
    op.create_index("ix_contest_problems_contest_id", "contest_problems", ["contest_id"], unique=False)
    op.create_index("ix_contest_problems_problem_id", "contest_problems", ["problem_id"], unique=False)

    op.add_column("submissions", sa.Column("contest_id", sa.BigInteger(), nullable=True))
    op.create_index("ix_submissions_contest_id", "submissions", ["contest_id"], unique=False)
    op.create_foreign_key(
        "fk_submissions_contest_id_contests",
        "submissions",
        "contests",
        ["contest_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    """Drop contests schema additions."""
    op.drop_constraint("fk_submissions_contest_id_contests", "submissions", type_="foreignkey")
    op.drop_index("ix_submissions_contest_id", table_name="submissions")
    op.drop_column("submissions", "contest_id")

    op.drop_index("ix_contest_problems_problem_id", table_name="contest_problems")
    op.drop_index("ix_contest_problems_contest_id", table_name="contest_problems")
    op.drop_table("contest_problems")

    op.drop_index("ix_contests_slug", table_name="contests")
    op.drop_table("contests")
