"""Submission endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_current_user, get_db
from app.core.enums import JudgeStatus, ProgrammingLanguage, SUPPORTED_SUBMISSION_LANGUAGES
from app.core.roles import is_admin_user
from app.models.user import User
from app.schemas.submission import JudgeResultRead, SubmissionCreate, SubmissionDetail, SubmissionPage, SubmissionRead
from app.services.contest_service import get_contest_by_id, is_contest_active, is_problem_in_contest, is_registered_for_contest
from app.services.problem_service import get_problem_by_id
from app.services.submission_service import (
    create_submission,
    get_submission_by_id,
    list_submissions,
    list_submissions_for_user,
    mark_submission_dispatch_failed,
    retry_submissions,
    retry_submission,
    run_submission_pipeline,
)

router = APIRouter(prefix="/submissions", tags=["submissions"])


SUPPORTED_SUBMISSION_LANGUAGE_VALUES = {language.value for language in SUPPORTED_SUBMISSION_LANGUAGES}


def _build_submission_read(submission) -> SubmissionRead:
    """Serialize a submission summary, including computed list-view fields."""
    return SubmissionRead.model_validate(
        {
            "id": submission.id,
            "user_id": submission.user_id,
            "author_username": submission.author_username,
            "problem_id": submission.problem_id,
            "problem_title": submission.problem_title,
            "problem_slug": submission.problem_slug,
            "problem_public_id": submission.problem_public_id,
            "contest_id": submission.contest_id,
            "contest_title": submission.contest_title,
            "language": submission.language,
            "source_code": submission.source_code,
            "status": submission.status,
            "max_execution_time_ms": submission.max_execution_time_ms,
            "max_memory_kb": submission.max_memory_kb,
            "created_at": submission.created_at,
        }
    )


@router.get("", response_model=SubmissionPage)
def read_submissions(
    status_filter: JudgeStatus | None = Query(default=None, alias="status"),
    language: ProgrammingLanguage | None = Query(default=None),
    problem_id: int | None = Query(default=None, gt=0),
    contest_id: int | None = Query(default=None, ge=-1),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmissionPage:
    """Return the global submissions feed for authenticated users."""
    _ = current_user
    submissions, total = list_submissions(
        db,
        status=status_filter,
        language=language.value if language is not None else None,
        problem_id=problem_id,
        contest_id=contest_id,
        query=q,
        page=page,
        page_size=page_size,
    )
    total_pages = max(1, (total + page_size - 1) // page_size)
    return SubmissionPage(
        items=[_build_submission_read(submission) for submission in submissions],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.get("/my", response_model=SubmissionPage)
def read_my_submissions(
    status_filter: JudgeStatus | None = Query(default=None, alias="status"),
    language: ProgrammingLanguage | None = Query(default=None),
    problem_id: int | None = Query(default=None, gt=0),
    contest_id: int | None = Query(default=None, ge=-1),
    q: str | None = Query(default=None, max_length=100),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmissionPage:
    """Return the current user's submissions."""
    submissions, total = list_submissions_for_user(
        db,
        current_user.id,
        status=status_filter,
        language=language.value if language is not None else None,
        problem_id=problem_id,
        contest_id=contest_id,
        query=q,
        page=page,
        page_size=page_size,
    )
    total_pages = max(1, (total + page_size - 1) // page_size)
    return SubmissionPage(
        items=[_build_submission_read(submission) for submission in submissions],
        total=total,
        page=page,
        page_size=page_size,
        total_pages=total_pages,
    )


@router.post("", response_model=SubmissionRead, status_code=status.HTTP_201_CREATED)
def submit_code(
    payload: SubmissionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmissionRead:
    """Create a new submission in PENDING state."""
    problem = get_problem_by_id(db, payload.problem_id)
    if problem is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Problem not found")

    if payload.language.value not in SUPPORTED_SUBMISSION_LANGUAGE_VALUES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported language. Available languages: c11, cpp20, java17, javascript, python311.",
        )

    if payload.contest_id is not None:
        contest = get_contest_by_id(db, payload.contest_id)
        if contest is None or not contest.is_published:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")
        if not is_problem_in_contest(contest, payload.problem_id):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Problem is not part of this contest")
        if not is_registered_for_contest(contest, current_user.id):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please register for the contest before submitting")
        if not is_contest_active(contest):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest is not accepting submissions")

    submission = create_submission(db, current_user.id, payload)
    try:
        run_submission_pipeline(submission.id)
    except Exception as exc:
        mark_submission_dispatch_failed(submission.id, f"Judge dispatch failed: {exc}")
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Judge queue is currently unavailable") from exc
    return _build_submission_read(submission)


@router.get("/{submission_id}", response_model=SubmissionDetail)
def read_submission(
    submission_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SubmissionDetail:
    """Return a submission detail page for its owner."""
    submission = get_submission_by_id(db, submission_id)
    if submission is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")

    if submission.user_id != current_user.id and not is_admin_user(current_user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied")

    testcase_map = {}
    if submission.problem is not None and submission.problem.test_cases:
        ordered_test_cases = sorted(submission.problem.test_cases, key=lambda item: item.id)
        testcase_map = {index: test_case for index, test_case in enumerate(ordered_test_cases, start=1)}

    judge_results = []
    for result in submission.judge_results:
        test_case = testcase_map.get(result.testcase_index)
        judge_results.append(
            JudgeResultRead.model_validate(
                {
                    "id": result.id,
                    "submission_id": result.submission_id,
                    "testcase_index": result.testcase_index,
                    "status": result.status,
                    "execution_time_ms": result.execution_time_ms,
                    "memory_kb": result.memory_kb,
                    "stdout": result.stdout,
                    "stderr": result.stderr,
                    "input_data": test_case.input_data if test_case is not None else None,
                    "expected_output": test_case.expected_output if test_case is not None else None,
                }
            )
        )

    return SubmissionDetail(
        **_build_submission_read(submission).model_dump(),
        judge_results=judge_results,
    )


@router.post("/{submission_id}/retry", response_model=SubmissionRead)
def retry_failed_submission(
    submission_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> SubmissionRead:
    """Allow admins to retry one failed submission."""
    try:
        submission = retry_submission(db, submission_id)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if submission is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Submission not found")
    return _build_submission_read(submission)


@router.post("/retry-batch")
def retry_failed_submissions_batch(
    submission_ids: list[int],
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> dict[str, list]:
    """Allow admins to retry multiple failed submissions."""
    queued, rejected = retry_submissions(db, submission_ids)
    return {
        "queued_ids": [submission.id for submission in queued],
        "rejected": rejected,
    }
