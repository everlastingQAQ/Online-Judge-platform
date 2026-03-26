"""Profile schemas used by the personal dashboard page."""

from datetime import date, datetime

from pydantic import BaseModel
from app.schemas.user import PublicUserRead, UserRead


class ProfileSummary(BaseModel):
    """Aggregated counters for one user profile."""

    solved_problem_count: int
    accepted_submission_count: int
    total_submission_count: int
    acceptance_rate: float
    first_accepted_at: datetime | None
    last_submission_at: datetime | None


class ActivityDay(BaseModel):
    """One day activity bucket for the profile heatmap."""

    date: date
    submission_count: int


class ActivitySummary(BaseModel):
    """Aggregated activity counters for the profile heatmap."""

    submissions_last_year: int
    active_days_last_year: int
    current_streak_days: int
    max_streak_days: int


class ProfileResponse(BaseModel):
    """Personal homepage payload for the authenticated user."""

    user: UserRead
    summary: ProfileSummary
    activity_summary: ActivitySummary
    activity_days: list[ActivityDay]


class PublicProfileResponse(BaseModel):
    """Public profile payload safe to expose to other users."""

    user: PublicUserRead
    summary: ProfileSummary
    activity_summary: ActivitySummary
    activity_days: list[ActivityDay]
