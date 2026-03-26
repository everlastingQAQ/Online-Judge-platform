"""Add per-problem discussion comments."""

from alembic import op
import sqlalchemy as sa


revision = "20260325_000011"
down_revision = "20260325_000010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Create problem discussion comments table."""
    op.create_table(
        "problem_discussion_comments",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("problem_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("parent_id", sa.BigInteger(), nullable=True),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("is_hidden", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("is_deleted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["parent_id"], ["problem_discussion_comments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["problem_id"], ["problems.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_problem_discussion_comments_problem_id", "problem_discussion_comments", ["problem_id"])
    op.create_index("ix_problem_discussion_comments_user_id", "problem_discussion_comments", ["user_id"])
    op.create_index("ix_problem_discussion_comments_parent_id", "problem_discussion_comments", ["parent_id"])


def downgrade() -> None:
    """Drop problem discussion comments table."""
    op.drop_index("ix_problem_discussion_comments_parent_id", table_name="problem_discussion_comments")
    op.drop_index("ix_problem_discussion_comments_user_id", table_name="problem_discussion_comments")
    op.drop_index("ix_problem_discussion_comments_problem_id", table_name="problem_discussion_comments")
    op.drop_table("problem_discussion_comments")
