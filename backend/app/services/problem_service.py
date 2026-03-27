"""Problem query service layer."""

from sqlalchemy import Select, false, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.enums import DifficultyLevel, JudgeStatus
from app.models.problem import Problem
from app.models.problem_tag import ProblemTag
from app.models.problem_tag_assignment import ProblemTagAssignment
from app.models.submission import Submission
from app.schemas.problem import ProblemRead, ProblemSampleRead
from app.services.problem_tag_service import normalize_problem_tags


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
    statement: Select[tuple[Problem]] = select(Problem).options(
        selectinload(Problem.tag_links).selectinload(ProblemTagAssignment.tag)
    )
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
        normalized_tags = normalize_problem_tags([tag])
        normalized_tag = normalized_tags[0] if normalized_tags else ""
        if normalized_tag:
            statement = statement.join(Problem.tag_links).join(ProblemTagAssignment.tag).where(ProblemTag.name == normalized_tag)
        else:
            statement = statement.where(false())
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
    return list(db.scalars(select(ProblemTag.name).order_by(ProblemTag.name.asc())))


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

    statement = (
        select(Problem)
        .options(
            selectinload(Problem.test_cases),
            selectinload(Problem.tag_links).selectinload(ProblemTagAssignment.tag),
        )
        .where(
            or_(
                func.lower(Problem.domjudge_problem_id) == normalized.lower(),
                func.lower(Problem.slug) == normalized.lower(),
            )
        )
    )
    problem = db.scalar(statement)
    if problem is not None:
        return problem

    if normalized.isdigit():
        return db.scalar(
            select(Problem)
            .options(
                selectinload(Problem.test_cases),
                selectinload(Problem.tag_links).selectinload(ProblemTagAssignment.tag),
            )
            .where(Problem.id == int(normalized))
        )

    return None


def build_problem_read(problem: Problem) -> ProblemRead:
    """Build a public problem payload with all visible sample pairs."""
    sample_cases = sorted(
        (test_case for test_case in problem.test_cases if test_case.is_sample),
        key=lambda item: item.id,
    )
    samples = [
        ProblemSampleRead(input=test_case.input_data, output=test_case.expected_output)
        for test_case in sample_cases
    ]
    if not samples:
        samples = [ProblemSampleRead(input=problem.sample_input, output=problem.sample_output)]

    payload = ProblemRead.model_validate(problem).model_dump()
    payload["samples"] = [sample.model_dump() for sample in samples]
    return ProblemRead.model_validate(payload)
