"""Admin services for problem and testcase management."""

from sqlalchemy import delete, select
from sqlalchemy.orm import Session, selectinload

from app.models.contest_problem import ContestProblem
from app.models.judge_result import JudgeResult
from app.models.problem import Problem
from app.models.problem_tag_assignment import ProblemTagAssignment
from app.models.submission import Submission
from app.models.test_case import TestCase
from app.schemas.problem import ProblemCreate, ProblemUpdate, TestCaseCreate, TestCaseUpdate
from app.services.problem_tag_service import delete_orphan_problem_tags, sync_problem_tags


def _normalize_source(source: str | None) -> str | None:
    if source is None:
        return None
    normalized = source.strip()
    return normalized or None


def list_admin_problems(db: Session) -> list[Problem]:
    """Return all problems for admin management."""
    statement = (
        select(Problem)
        .options(selectinload(Problem.tag_links).selectinload(ProblemTagAssignment.tag))
        .order_by(Problem.created_at.desc(), Problem.id.desc())
    )
    return list(db.scalars(statement))


def get_admin_problem_by_id(db: Session, problem_id: int) -> Problem | None:
    """Return one problem with testcase details for admin management."""
    statement = (
        select(Problem)
        .options(
            selectinload(Problem.test_cases),
            selectinload(Problem.tag_links).selectinload(ProblemTagAssignment.tag),
        )
        .where(Problem.id == problem_id)
    )
    return db.scalar(statement)


def create_problem(db: Session, payload: ProblemCreate) -> Problem:
    """Create a new problem."""
    data = payload.model_dump(exclude={"tags"})
    data["source"] = _normalize_source(data.get("source"))
    problem = Problem(**data, tags_raw="[]")
    db.add(problem)
    db.flush()
    sync_problem_tags(db, problem, payload.tags)
    db.commit()
    db.refresh(problem)
    return problem


def update_problem(db: Session, problem: Problem, payload: ProblemUpdate) -> Problem:
    """Update an existing problem."""
    for field, value in payload.model_dump(exclude={"tags"}).items():
        setattr(problem, field, _normalize_source(value) if field == "source" else value)
    sync_problem_tags(db, problem, payload.tags)
    delete_orphan_problem_tags(db)

    db.commit()
    db.refresh(problem)
    return problem


def get_problem_by_slug(db: Session, slug: str) -> Problem | None:
    """Return a problem by slug for uniqueness checks."""
    return db.scalar(select(Problem).where(Problem.slug == slug))


def create_test_case(db: Session, problem_id: int, payload: TestCaseCreate) -> TestCase:
    """Create a testcase under a problem."""
    test_case = TestCase(problem_id=problem_id, **payload.model_dump())
    db.add(test_case)
    db.commit()
    db.refresh(test_case)
    return test_case


def get_test_case_by_id(db: Session, test_case_id: int) -> TestCase | None:
    """Return one testcase by id."""
    return db.get(TestCase, test_case_id)


def update_test_case(db: Session, test_case: TestCase, payload: TestCaseUpdate) -> TestCase:
    """Update an existing testcase."""
    for field, value in payload.model_dump().items():
        setattr(test_case, field, value)

    db.commit()
    db.refresh(test_case)
    return test_case


def delete_test_case(db: Session, test_case: TestCase) -> None:
    """Delete one testcase."""
    db.delete(test_case)
    db.commit()


def delete_problem(db: Session, problem: Problem) -> None:
    """Delete one problem and cascade its child records."""
    submission_ids = select(Submission.id).where(Submission.problem_id == problem.id)
    db.execute(delete(JudgeResult).where(JudgeResult.submission_id.in_(submission_ids)))
    db.execute(delete(Submission).where(Submission.problem_id == problem.id))
    db.execute(delete(ContestProblem).where(ContestProblem.problem_id == problem.id))
    db.execute(delete(TestCase).where(TestCase.problem_id == problem.id))
    db.delete(problem)
    db.flush()
    delete_orphan_problem_tags(db)
    db.commit()


def create_problem_with_test_cases(db: Session, payload, test_cases: list[TestCaseCreate]) -> Problem:
    """Create one problem and its ordered testcases in a single transaction."""
    data = payload.model_dump(exclude={"tags"})
    data["source"] = _normalize_source(data.get("source"))
    problem = Problem(
        **data,
        tags_raw="[]",
    )
    db.add(problem)
    db.flush()
    sync_problem_tags(db, problem, payload.tags)

    for test_case in test_cases:
        db.add(TestCase(problem_id=problem.id, **test_case.model_dump()))

    db.commit()
    db.refresh(problem)
    return problem


def replace_test_cases_for_problem(db: Session, problem_id: int, test_cases: list[TestCaseCreate]) -> list[TestCase]:
    """Replace all testcases for one problem in a single transaction."""
    db.execute(delete(TestCase).where(TestCase.problem_id == problem_id))
    for test_case in test_cases:
        db.add(TestCase(problem_id=problem_id, **test_case.model_dump()))
    db.commit()
    statement = select(TestCase).where(TestCase.problem_id == problem_id).order_by(TestCase.id.asc())
    return list(db.scalars(statement))
