"""Add likes and pinning for problem discussion comments."""

from alembic import op
import sqlalchemy as sa


revision = "20260325_000012"
down_revision = "20260325_000011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Add discussion comment likes table and pin flag."""
    op.add_column(
        "problem_discussion_comments",
        sa.Column("is_pinned", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_table(
        "problem_discussion_comment_likes",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("comment_id", sa.BigInteger(), nullable=False),
        sa.Column("user_id", sa.BigInteger(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["comment_id"], ["problem_discussion_comments.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("comment_id", "user_id", name="uq_problem_discussion_comment_like"),
    )
    op.create_index("ix_problem_discussion_comment_likes_comment_id", "problem_discussion_comment_likes", ["comment_id"])
    op.create_index("ix_problem_discussion_comment_likes_user_id", "problem_discussion_comment_likes", ["user_id"])


def downgrade() -> None:
    """Drop discussion comment likes table and pin flag."""
    op.drop_index("ix_problem_discussion_comment_likes_user_id", table_name="problem_discussion_comment_likes")
    op.drop_index("ix_problem_discussion_comment_likes_comment_id", table_name="problem_discussion_comment_likes")
    op.drop_table("problem_discussion_comment_likes")
    op.drop_column("problem_discussion_comments", "is_pinned")
