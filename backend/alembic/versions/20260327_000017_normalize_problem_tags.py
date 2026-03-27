"""Normalize problem tags into dedicated tables.

Revision ID: 20260327_000017
Revises: 20260326_000016
Create Date: 2026-03-27 13:50:00
"""

import json

from alembic import op
import sqlalchemy as sa


revision = "20260327_000017"
down_revision = "20260326_000016"
branch_labels = None
depends_on = None


problem_tags = sa.table(
    "problem_tags",
    sa.column("id", sa.Integer()),
    sa.column("name", sa.String(length=50)),
)

problem_tag_assignments = sa.table(
    "problem_tag_assignments",
    sa.column("problem_id", sa.BigInteger()),
    sa.column("tag_id", sa.Integer()),
    sa.column("sort_order", sa.Integer()),
)

problems = sa.table(
    "problems",
    sa.column("id", sa.BigInteger()),
    sa.column("tags_raw", sa.Text()),
)


def _normalize_tags(raw_value: str | None) -> list[str]:
    try:
        parsed = json.loads(raw_value or "[]")
    except json.JSONDecodeError:
        return []
    if not isinstance(parsed, list):
        return []

    normalized: list[str] = []
    seen: set[str] = set()
    for item in parsed:
        tag = str(item).strip().lower()
        if not tag or tag in seen:
            continue
        seen.add(tag)
        normalized.append(tag)
    return normalized


def upgrade() -> None:
    op.create_table(
        "problem_tags",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(length=50), nullable=False),
        sa.UniqueConstraint("name", name="uq_problem_tags_name"),
    )
    op.create_index("ix_problem_tags_name", "problem_tags", ["name"], unique=True)

    op.create_table(
        "problem_tag_assignments",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("problem_id", sa.BigInteger(), sa.ForeignKey("problems.id", ondelete="CASCADE"), nullable=False),
        sa.Column("tag_id", sa.Integer(), sa.ForeignKey("problem_tags.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sort_order", sa.Integer(), nullable=False, server_default="0"),
        sa.UniqueConstraint("problem_id", "tag_id", name="uq_problem_tag_assignments_problem_tag"),
    )
    op.create_index("ix_problem_tag_assignments_problem_id", "problem_tag_assignments", ["problem_id"])
    op.create_index("ix_problem_tag_assignments_tag_id", "problem_tag_assignments", ["tag_id"])

    bind = op.get_bind()
    tag_id_by_name: dict[str, int] = {}

    for problem_id, tags_raw in bind.execute(sa.select(problems.c.id, problems.c.tags_raw)):
        for sort_order, name in enumerate(_normalize_tags(tags_raw)):
            tag_id = tag_id_by_name.get(name)
            if tag_id is None:
                result = bind.execute(problem_tags.insert().values(name=name))
                inserted = result.inserted_primary_key
                tag_id = int(inserted[0]) if inserted and inserted[0] is not None else int(
                    bind.execute(sa.select(problem_tags.c.id).where(problem_tags.c.name == name)).scalar_one()
                )
                tag_id_by_name[name] = tag_id

            bind.execute(
                problem_tag_assignments.insert().values(
                    problem_id=problem_id,
                    tag_id=tag_id,
                    sort_order=sort_order,
                )
            )


def downgrade() -> None:
    op.drop_index("ix_problem_tag_assignments_tag_id", table_name="problem_tag_assignments")
    op.drop_index("ix_problem_tag_assignments_problem_id", table_name="problem_tag_assignments")
    op.drop_table("problem_tag_assignments")
    op.drop_index("ix_problem_tags_name", table_name="problem_tags")
    op.drop_table("problem_tags")
