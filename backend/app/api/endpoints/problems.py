"""Problem query endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_optional_current_user
from app.core.enums import DifficultyLevel
from app.models.user import User
from app.schemas.problem import ProblemListItem, ProblemListPage, ProblemRead
from app.services.problem_service import (
    build_problem_read,
    get_problem_by_public_ref,
    list_problem_tags,
    list_problems,
    list_solved_problem_ids_for_user,
)

router = APIRouter(prefix="/problems", tags=["problems"])


@router.get("", response_model=ProblemListPage)
def read_problems(
    q: str | None = Query(default=None, min_length=1),
    difficulty: DifficultyLevel | None = Query(default=None),
    tag: str | None = Query(default=None, max_length=50),
    solved: bool | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=60),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> ProblemListPage:
    """Return all public problems in a simple list."""
    solved_problem_ids = list_solved_problem_ids_for_user(db, current_user.id) if current_user is not None else set()
    problems, total = list_problems(
        db,
        query=q,
        difficulty=difficulty,
        tag=tag,
        solved=solved,
        solved_problem_ids=solved_problem_ids,
        page=page,
        page_size=page_size,
    )
    total_pages = max(1, (total + page_size - 1) // page_size)
    return ProblemListPage(
        items=[
            ProblemListItem.model_validate(
                {
                    **ProblemListItem.model_validate(problem).model_dump(),
                    "is_solved": problem.id in solved_problem_ids,
                }
            )
            for problem in problems
        ],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
        available_tags=list_problem_tags(db),
    )


@router.get("/{problem_ref}", response_model=ProblemRead)
def read_problem(problem_ref: str, db: Session = Depends(get_db)) -> ProblemRead:
    """Return full problem detail by public identifier, slug, or legacy numeric ID."""
    problem = get_problem_by_public_ref(db, problem_ref)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    return build_problem_read(problem)
