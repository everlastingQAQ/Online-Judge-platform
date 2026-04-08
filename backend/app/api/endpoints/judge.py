"""Public judge monitoring endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_db, get_optional_current_user
from app.core.config import settings
from app.core.enums import JudgeStatus, SUPPORTED_SUBMISSION_LANGUAGES
from app.core.roles import is_admin_user
from app.models.user import User
from app.schemas.judge_admin import JudgeFailureSubmissionRead, JudgeOverviewResponse
from app.services.judge0_service import get_supported_judge0_languages
from app.services.judge_queue_service import get_queue_length, get_worker_heartbeat
from app.services.submission_service import (
    get_accepted_trend,
    get_failure_breakdown,
    get_submission_status_counts,
    get_wrong_answer_trend,
    list_failed_submissions,
)

router = APIRouter(prefix="/judge", tags=["judge"])


def _build_failure_rows(db: Session, *, status: JudgeStatus | None = None) -> list[JudgeFailureSubmissionRead]:
    rows: list[JudgeFailureSubmissionRead] = []
    for submission in list_failed_submissions(db, status=status):
        last_error = None
        if submission.judge_results:
            sorted_results = sorted(submission.judge_results, key=lambda item: (item.testcase_index, item.id))
            for result in sorted_results:
                if result.stderr:
                    last_error = result.stderr.strip()
                    break
        rows.append(
            JudgeFailureSubmissionRead(
                id=submission.id,
                user_id=submission.user_id,
                author_username=submission.author_username,
                problem_id=submission.problem_id,
                problem_title=submission.problem_title,
                contest_id=submission.contest_id,
                contest_title=submission.contest_title,
                language=submission.language,
                status=submission.status,
                max_execution_time_ms=submission.max_execution_time_ms,
                max_memory_kb=submission.max_memory_kb,
                created_at=submission.created_at,
                last_error=last_error,
            )
        )
    return rows


@router.get("/overview", response_model=JudgeOverviewResponse)
def read_judge_overview(
    status_filter: JudgeStatus | None = Query(default=None, alias="status"),
    current_user: User | None = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
) -> JudgeOverviewResponse:
    """Return public judge overview and admin-only failed submissions."""
    is_admin = is_admin_user(current_user)

    counts = get_submission_status_counts(db)
    failure_breakdown = get_failure_breakdown(db)
    accepted_trend = get_accepted_trend(db)
    wrong_answer_trend = get_wrong_answer_trend(db)
    queue_length = None
    queue_error = None
    try:
        queue_length = get_queue_length()
    except Exception as exc:  # pragma: no cover - depends on runtime infra
        queue_error = str(exc)
    worker_last_seen_at = None
    worker_status = "offline"
    worker_heartbeat_age_seconds = None
    try:
        worker_last_seen_at = get_worker_heartbeat()
    except Exception as exc:  # pragma: no cover - depends on runtime infra
        queue_error = queue_error or str(exc)

    if worker_last_seen_at is not None:
        worker_heartbeat_age_seconds = max(
            0,
            int((datetime.now(timezone.utc) - worker_last_seen_at).total_seconds()),
        )
        worker_status = (
            "healthy"
            if worker_heartbeat_age_seconds <= settings.judge_worker_heartbeat_timeout_seconds
            else "stale"
        )

    supported_languages = list(SUPPORTED_SUBMISSION_LANGUAGES)
    if settings.judge_backend == "judge0":
        supported_languages = get_supported_judge0_languages()

    return JudgeOverviewResponse(
        judge_backend=settings.judge_backend,
        supported_languages=supported_languages,
        can_view_failed_submissions=is_admin,
        queue_length=queue_length,
        queue_error=queue_error,
        accepted_count=counts["accepted"],
        pending_count=counts["pending"],
        running_count=counts["running"],
        failed_count=counts["failed"],
        failure_breakdown=failure_breakdown,
        accepted_trend=accepted_trend,
        wrong_answer_trend=wrong_answer_trend,
        runs_per_testcase=settings.judge_runs_per_testcase,
        max_retry_attempts=settings.judge_max_retry_attempts,
        worker_status=worker_status,
        worker_last_seen_at=worker_last_seen_at,
        worker_heartbeat_age_seconds=worker_heartbeat_age_seconds,
        recent_failed_submissions=_build_failure_rows(db, status=status_filter) if is_admin else [],
        updated_at=datetime.now(timezone.utc),
    )
