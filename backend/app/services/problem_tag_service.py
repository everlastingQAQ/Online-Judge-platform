"""Shared helpers for normalized problem tags."""

import json

from sqlalchemy import exists, select
from sqlalchemy.orm import Session

from app.models.problem import Problem
from app.models.problem_tag import ProblemTag
from app.models.problem_tag_assignment import ProblemTagAssignment


def normalize_problem_tags(tags: list[str]) -> list[str]:
    """Return de-duplicated, normalized problem tags."""
    normalized: list[str] = []
    seen: set[str] = set()
    for raw_tag in tags:
        tag = str(raw_tag).strip().lower()
        if not tag or tag in seen:
            continue
        seen.add(tag)
        normalized.append(tag)
    return normalized


def parse_problem_tags(raw_value: str | None) -> list[str]:
    """Parse and normalize legacy tags_raw content."""
    try:
        parsed = json.loads(raw_value or "[]")
    except json.JSONDecodeError:
        return []
    if not isinstance(parsed, list):
        return []
    return normalize_problem_tags([str(item) for item in parsed])


def sync_problem_tags(db: Session, problem: Problem, tags: list[str]) -> list[str]:
    """Sync normalized tag rows and assignment rows for one problem."""
    normalized = normalize_problem_tags(tags)
    problem.tags_raw = json.dumps(normalized, ensure_ascii=True)

    existing_links = {
        link.tag.name: link
        for link in problem.tag_links
        if link.tag is not None and link.tag.name
    }

    tags_by_name: dict[str, ProblemTag] = {}
    if normalized:
        for tag in db.scalars(select(ProblemTag).where(ProblemTag.name.in_(normalized))):
            tags_by_name[tag.name] = tag

    for order, name in enumerate(normalized):
        tag = tags_by_name.get(name)
        if tag is None:
            tag = ProblemTag(name=name)
            db.add(tag)
            db.flush()
            tags_by_name[name] = tag

        link = existing_links.pop(name, None)
        if link is None:
            db.add(ProblemTagAssignment(problem=problem, tag=tag, sort_order=order))
            continue

        link.tag = tag
        link.sort_order = order

    for stale_link in existing_links.values():
        db.delete(stale_link)

    return normalized


def delete_orphan_problem_tags(db: Session) -> None:
    """Delete tag rows no longer referenced by any problem."""
    orphan_ids = db.scalars(
        select(ProblemTag.id).where(
            ~exists().where(ProblemTagAssignment.tag_id == ProblemTag.id)
        )
    ).all()
    if not orphan_ids:
        return

    for tag in db.scalars(select(ProblemTag).where(ProblemTag.id.in_(orphan_ids))):
        db.delete(tag)
