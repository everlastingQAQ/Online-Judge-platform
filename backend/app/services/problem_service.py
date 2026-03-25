"""Problem query service layer."""

import json

from sqlalchemy import Select, false, func, or_, select
from sqlalchemy.orm import Session

from app.core.enums import DifficultyLevel, JudgeStatus
from app.models.problem import Problem
from app.models.submission import Submission


def list_problems(
    db: Session,
    *,
    query: str | None = None,
    difficulty: DifficultyLevel | None = None,
    tag: str | None = None,
    solved: bool | None = None,
    solved_problem_ids: set[int] | None = None,
    page: int = 1,
    page_size: int = 12,
) -> tuple[list[Problem], int]:
    """Return paginated problems ordered by creation time and ID."""
    statement: Select[tuple[Problem]] = select(Problem)
    if query:
        like_pattern = f"%{query.strip()}%"
        statement = statement.where(
            Problem.title.ilike(like_pattern)
            | Problem.slug.ilike(like_pattern)
            | Problem.domjudge_problem_id.ilike(like_pattern)
        )
    if difficulty is not None:
        statement = statement.where(Problem.difficulty == difficulty)
    if tag:
        normalized_tag = tag.strip().lower()
        if normalized_tag:
            statement = statement.where(Problem.tags_raw.ilike(f'%"{normalized_tag}"%'))
    if solved is not None and solved_problem_ids is not None:
        if solved and solved_problem_ids:
            statement = statement.where(Problem.id.in_(solved_problem_ids))
        elif solved:
            statement = statement.where(false())
        elif solved_problem_ids:
            statement = statement.where(~Problem.id.in_(solved_problem_ids))

    statement = statement.order_by(Problem.created_at.desc(), Problem.id.desc())
    counted = statement.order_by(None).subquery()
    total = int(db.scalar(select(func.count()).select_from(counted)) or 0)
    offset = max(page - 1, 0) * page_size
    return list(db.scalars(statement.offset(offset).limit(page_size))), total


def list_problem_tags(db: Session) -> list[str]:
    """Return all known tags across problems."""
    rows = db.execute(select(Problem.tags_raw).where(Problem.tags_raw.is_not(None))).scalars().all()
    tags: set[str] = set()
    for raw_value in rows:
        try:
            parsed = json.loads(raw_value or "[]")
        except json.JSONDecodeError:
            continue
        if not isinstance(parsed, list):
            continue
        for item in parsed:
            tag = str(item).strip()
            if tag:
                tags.add(tag)
    return sorted(tags)


def list_solved_problem_ids_for_user(db: Session, user_id: int) -> set[int]:
    """Return solved problem ids for one user across the whole site."""
    statement = (
        select(Submission.problem_id)
        .where(
            Submission.user_id == user_id,
            Submission.status == JudgeStatus.AC,
        )
        .group_by(Submission.problem_id)
    )
    return {int(problem_id) for problem_id in db.scalars(statement)}


def get_problem_by_id(db: Session, problem_id: int) -> Problem | None:
    """Return one problem by primary key."""
    return db.get(Problem, problem_id)


def get_problem_by_public_ref(db: Session, problem_ref: str) -> Problem | None:
    """Return one problem by public identifier, slug, or legacy numeric ID."""
    normalized = problem_ref.strip()
    if not normalized:
        return None

    statement = select(Problem).where(
        or_(
            func.lower(Problem.domjudge_problem_id) == normalized.lower(),
            func.lower(Problem.slug) == normalized.lower(),
        )
    )
    problem = db.scalar(statement)
    if problem is not None:
        return problem

    if normalized.isdigit():
        return db.get(Problem, int(normalized))

    return None
