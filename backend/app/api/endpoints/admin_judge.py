"""Admin judge monitoring endpoints."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_db
from app.core.enums import JudgeStatus
from app.models.user import User
from app.schemas.judge_admin import (
    JudgeRejudgeScopeRequest,
    JudgeRejudgeScopeResponse,
    JudgeRetryBatchRequest,
    JudgeRetryBatchResponse,
)
from app.services.contest_service import get_contest_by_id
from app.services.problem_service import get_problem_by_id
from app.services.submission_service import rejudge_submissions, retry_submissions

router = APIRouter(prefix="/admin/judge", tags=["admin-judge"])


@router.post("/retry-batch", response_model=JudgeRetryBatchResponse)
def retry_failed_submissions_batch(
    payload: JudgeRetryBatchRequest,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> JudgeRetryBatchResponse:
    """Retry multiple failed submissions from the monitoring page."""
    queued, rejected = retry_submissions(db, payload.submission_ids)
    return JudgeRetryBatchResponse(
        queued_ids=[submission.id for submission in queued],
        rejected=rejected,
    )


@router.post("/rejudge/problems/{problem_id}", response_model=JudgeRejudgeScopeResponse)
def rejudge_problem_submissions(
    problem_id: int,
    payload: JudgeRejudgeScopeRequest,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> JudgeRejudgeScopeResponse:
    """Rejudge all finished submissions belonging to one problem."""
    if get_problem_by_id(db, problem_id) is None:
        raise HTTPException(status_code=404, detail="Problem not found")

    matched_count, queued_ids, rejected = rejudge_submissions(db, problem_id=problem_id, status=payload.status)
    return JudgeRejudgeScopeResponse(
        matched_count=matched_count,
        queued_count=len(queued_ids),
        rejected_count=len(rejected),
        rejected=rejected,
    )


@router.post("/rejudge/contests/{contest_id}", response_model=JudgeRejudgeScopeResponse)
def rejudge_contest_submissions(
    contest_id: int,
    payload: JudgeRejudgeScopeRequest,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> JudgeRejudgeScopeResponse:
    """Rejudge all finished submissions belonging to one contest."""
    if get_contest_by_id(db, contest_id) is None:
        raise HTTPException(status_code=404, detail="Contest not found")

    matched_count, queued_ids, rejected = rejudge_submissions(db, contest_id=contest_id, status=payload.status)
    return JudgeRejudgeScopeResponse(
        matched_count=matched_count,
        queued_count=len(queued_ids),
        rejected_count=len(rejected),
        rejected=rejected,
    )
