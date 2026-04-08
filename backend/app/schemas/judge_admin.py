"""Admin judge monitoring schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import JudgeStatus, ProgrammingLanguage


class JudgeFailureSubmissionRead(BaseModel):
    """Compact failed submission row for admin monitoring."""

    id: int
    user_id: int
    author_username: str | None = None
    problem_id: int
    problem_title: str | None = None
    contest_id: int | None = None
    contest_title: str | None = None
    language: ProgrammingLanguage
    status: JudgeStatus
    max_execution_time_ms: int | None = None
    max_memory_kb: int | None = None
    created_at: datetime
    last_error: str | None = None

    model_config = ConfigDict(from_attributes=True)


class JudgeOverviewResponse(BaseModel):
    """Admin judge overview dashboard payload."""

    judge_backend: str
    supported_languages: list[ProgrammingLanguage] = Field(default_factory=list)
    can_view_failed_submissions: bool = False
    queue_length: int | None = None
    queue_error: str | None = None
    accepted_count: int
    pending_count: int
    running_count: int
    failed_count: int
    failure_breakdown: dict[str, int]
    accepted_trend: list[dict[str, int | str]]
    wrong_answer_trend: list[dict[str, int | str]]
    runs_per_testcase: int
    max_retry_attempts: int
    worker_status: str
    worker_last_seen_at: datetime | None = None
    worker_heartbeat_age_seconds: int | None = None
    recent_failed_submissions: list[JudgeFailureSubmissionRead]
    updated_at: datetime


class JudgeRetryBatchRequest(BaseModel):
    """Batch retry payload for failed submissions."""

    submission_ids: list[int] = Field(default_factory=list)


class JudgeRetryBatchResponse(BaseModel):
    """Batch retry result summary."""

    queued_ids: list[int] = Field(default_factory=list)
    rejected: list[str] = Field(default_factory=list)


class JudgeRejudgeScopeRequest(BaseModel):
    """Admin payload for scoped rejudge actions."""

    status: JudgeStatus | None = None


class JudgeRejudgeScopeResponse(BaseModel):
    """Summary for one scoped rejudge operation."""

    matched_count: int
    queued_count: int
    rejected_count: int
    rejected: list[str] = Field(default_factory=list)
