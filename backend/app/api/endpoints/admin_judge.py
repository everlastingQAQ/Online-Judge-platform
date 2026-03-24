"""Admin judge monitoring endpoints."""

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_db
from app.core.enums import JudgeStatus
from app.models.user import User
from app.schemas.judge_admin import JudgeRetryBatchRequest, JudgeRetryBatchResponse
from app.services.submission_service import retry_submissions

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
