"""Leaderboard response schemas."""

from datetime import datetime

from pydantic import BaseModel


class LeaderboardEntry(BaseModel):
    """One leaderboard row."""

    rank: int
    user_id: int
    username: str
    avatar_key: str | None = None
    accepted_problem_count: int
    accepted_submission_count: int
    total_submission_count: int
    acceptance_rate: float
    recent_30d_submission_count: int
    first_accepted_at: datetime | None
    last_submission_at: datetime | None


class LeaderboardResponse(BaseModel):
    """Leaderboard payload returned by the public API."""

    items: list[LeaderboardEntry]
    generated_at: datetime
