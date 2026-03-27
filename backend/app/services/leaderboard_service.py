"""Leaderboard aggregation service."""

from datetime import datetime, timedelta, timezone

from sqlalchemy import case, distinct, func, select
from sqlalchemy.orm import Session

from app.core.enums import JudgeStatus
from app.models.submission import Submission
from app.models.user import User
from app.schemas.leaderboard import LeaderboardEntry, LeaderboardResponse


def get_leaderboard(db: Session) -> LeaderboardResponse:
    """Build a richer AC-count leaderboard from local submissions."""
    recent_window_start = datetime.now(timezone.utc) - timedelta(days=30)
    solved_problem_count = func.count(distinct(case((Submission.status == JudgeStatus.AC, Submission.problem_id))))
    accepted_submission_count = func.sum(case((Submission.status == JudgeStatus.AC, 1), else_=0))
    recent_30d_submission_count = func.sum(case((Submission.created_at >= recent_window_start, 1), else_=0))
    first_accepted_at = func.min(case((Submission.status == JudgeStatus.AC, Submission.created_at), else_=None))
    last_submission_at = func.max(Submission.created_at)

    statement = (
        select(
            User.id.label("user_id"),
            User.username.label("username"),
            User.avatar_key.label("avatar_key"),
            solved_problem_count.label("accepted_problem_count"),
            accepted_submission_count.label("accepted_submission_count"),
            func.count(Submission.id).label("total_submission_count"),
            recent_30d_submission_count.label("recent_30d_submission_count"),
            first_accepted_at.label("first_accepted_at"),
            last_submission_at.label("last_submission_at"),
        )
        .join(Submission, Submission.user_id == User.id)
        .group_by(User.id, User.username, User.avatar_key)
    )

    rows = db.execute(statement).all()
    sorted_rows = sorted(
        rows,
        key=lambda row: (
            -int(row.accepted_problem_count or 0),
            -(
                round((int(row.accepted_submission_count or 0) / row.total_submission_count) * 100, 1)
                if row.total_submission_count
                else 0.0
            ),
            -int(row.recent_30d_submission_count or 0),
            row.first_accepted_at or datetime.max.replace(tzinfo=timezone.utc),
            row.user_id,
        ),
    )
    items = [
        LeaderboardEntry(
            rank=index,
            user_id=row.user_id,
            username=row.username,
            avatar_key=row.avatar_key,
            accepted_problem_count=row.accepted_problem_count,
            accepted_submission_count=int(row.accepted_submission_count or 0),
            total_submission_count=row.total_submission_count,
            acceptance_rate=round((int(row.accepted_submission_count or 0) / row.total_submission_count) * 100, 1)
            if row.total_submission_count
            else 0.0,
            recent_30d_submission_count=int(row.recent_30d_submission_count or 0),
            first_accepted_at=row.first_accepted_at,
            last_submission_at=row.last_submission_at,
        )
        for index, row in enumerate(sorted_rows, start=1)
    ]
    return LeaderboardResponse(items=items, generated_at=datetime.now(timezone.utc))
