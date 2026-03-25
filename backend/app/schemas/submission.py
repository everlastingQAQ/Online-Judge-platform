"""Submission and judge result schemas."""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.core.enums import JudgeStatus, ProgrammingLanguage


class SubmissionCreate(BaseModel):
    """Payload used to create a new submission."""

    problem_id: int = Field(gt=0)
    contest_id: int | None = Field(default=None, gt=0)
    language: ProgrammingLanguage
    source_code: str = Field(min_length=1)


class JudgeResultRead(BaseModel):
    """Public per-testcase judge result."""

    id: int
    submission_id: int
    testcase_index: int
    status: JudgeStatus
    execution_time_ms: int | None
    memory_kb: int | None
    stdout: str | None
    stderr: str | None
    input_data: str | None = None
    expected_output: str | None = None

    model_config = ConfigDict(from_attributes=True)


class SubmissionRead(BaseModel):
    """Public submission summary."""

    id: int
    user_id: int
    author_username: str | None = None
    problem_id: int
    problem_title: str | None = None
    problem_slug: str | None = None
    problem_public_id: str | None = None
    contest_id: int | None = None
    contest_title: str | None = None
    language: ProgrammingLanguage
    source_code: str
    status: JudgeStatus
    max_execution_time_ms: int | None = None
    max_memory_kb: int | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SubmissionDetail(SubmissionRead):
    """Submission detail including nested judge results."""

    judge_results: list[JudgeResultRead] = Field(default_factory=list)


class SubmissionPage(BaseModel):
    """Paginated submission list response."""

    items: list[SubmissionRead] = Field(default_factory=list)
    total: int
    page: int
    page_size: int
    total_pages: int
