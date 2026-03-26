"""Profile aggregation service."""

from datetime import date, timedelta

from sqlalchemy import case, distinct, func, select
from sqlalchemy.orm import Session

from app.core.enums import JudgeStatus
from app.models.submission import Submission
from app.models.user import User
from app.schemas.profile import ActivityDay, ActivitySummary, ProfileResponse, ProfileSummary, PublicProfileResponse
from app.schemas.user import PublicUserRead, UserRead


def get_profile(db: Session, user: User) -> ProfileResponse:
    """Build a personal dashboard payload for the authenticated user."""
    solved_problem_count = func.count(distinct(case((Submission.status == JudgeStatus.AC, Submission.problem_id))))
    accepted_submission_count = func.sum(case((Submission.status == JudgeStatus.AC, 1), else_=0))
    first_accepted_at = func.min(case((Submission.status == JudgeStatus.AC, Submission.created_at), else_=None))
    last_submission_at = func.max(Submission.created_at)

    statement = (
        select(
            solved_problem_count.label("solved_problem_count"),
            accepted_submission_count.label("accepted_submission_count"),
            func.count(Submission.id).label("total_submission_count"),
            first_accepted_at.label("first_accepted_at"),
            last_submission_at.label("last_submission_at"),
        )
        .where(Submission.user_id == user.id)
    )
    row = db.execute(statement).one()

    total_submission_count = int(row.total_submission_count or 0)
    accepted_count = int(row.accepted_submission_count or 0)
    acceptance_rate = round((accepted_count / total_submission_count) * 100, 1) if total_submission_count else 0.0
    activity_days = _build_activity_days(db, user.id)
    activity_summary = _build_activity_summary(activity_days)

    return ProfileResponse(
        user=UserRead.model_validate(user),
        summary=ProfileSummary(
            solved_problem_count=int(row.solved_problem_count or 0),
            accepted_submission_count=accepted_count,
            total_submission_count=total_submission_count,
            acceptance_rate=acceptance_rate,
            first_accepted_at=row.first_accepted_at,
            last_submission_at=row.last_submission_at,
        ),
        activity_summary=activity_summary,
        activity_days=activity_days,
    )


def get_public_profile(db: Session, user: User) -> PublicProfileResponse:
    """Build a public profile payload for a named user."""
    profile = get_profile(db, user)
    return PublicProfileResponse(
        user=PublicUserRead.model_validate(user),
        summary=profile.summary,
        activity_summary=profile.activity_summary,
        activity_days=profile.activity_days,
    )


def _build_activity_days(db: Session, user_id: int) -> list[ActivityDay]:
    """Return daily submission counts for the recent year."""
    end_date = date.today()
    start_date = end_date - timedelta(days=364)
    activity_date = func.date(Submission.created_at)
    statement = (
        select(activity_date.label("activity_date"), func.count(Submission.id).label("submission_count"))
        .where(Submission.user_id == user_id, activity_date >= start_date)
        .group_by(activity_date)
        .order_by(activity_date.asc())
    )
    rows = db.execute(statement).all()
    counts_by_date = {row.activity_date: int(row.submission_count or 0) for row in rows}

    activity_days: list[ActivityDay] = []
    current_date = start_date
    while current_date <= end_date:
        activity_days.append(
            ActivityDay(
                date=current_date,
                submission_count=counts_by_date.get(current_date, 0),
            )
        )
        current_date += timedelta(days=1)

    return activity_days


def _build_activity_summary(activity_days: list[ActivityDay]) -> ActivitySummary:
    """Calculate streak and yearly activity counters from daily buckets."""
    submissions_last_year = sum(item.submission_count for item in activity_days)
    active_days_last_year = sum(1 for item in activity_days if item.submission_count > 0)

    current_streak_days = 0
    for item in reversed(activity_days):
        if item.submission_count <= 0:
            break
        current_streak_days += 1

    max_streak_days = 0
    rolling_streak = 0
    for item in activity_days:
        if item.submission_count > 0:
            rolling_streak += 1
            max_streak_days = max(max_streak_days, rolling_streak)
        else:
            rolling_streak = 0

    return ActivitySummary(
        submissions_last_year=submissions_last_year,
        active_days_last_year=active_days_last_year,
        current_streak_days=current_streak_days,
        max_streak_days=max_streak_days,
    )
