"""Contest query and leaderboard services."""

from __future__ import annotations

from copy import deepcopy
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.enums import JudgeStatus
from app.models.contest import Contest
from app.models.contest_announcement import ContestAnnouncement
from app.models.contest_participant import ContestParticipant
from app.models.contest_problem import ContestProblem
from app.models.contest_scoreboard_snapshot import ContestScoreboardSnapshot
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.user import User
from app.schemas.contest import ContestLeaderboardEntry, ContestLeaderboardProblemSummary, ContestLeaderboardResponse

CONTEST_SCOREBOARD_SNAPSHOT_KIND_CACHE = "cache"
CONTEST_SCOREBOARD_SNAPSHOT_KIND_RELEASED = "released"


def list_public_contests(db: Session) -> list[Contest]:
    """Return all published contests with problem associations loaded."""
    statement = (
        select(Contest)
        .options(
            selectinload(Contest.contest_problems).selectinload(ContestProblem.problem),
            selectinload(Contest.participants).selectinload(ContestParticipant.user),
            selectinload(Contest.scoreboard_snapshots),
            selectinload(Contest.announcements),
        )
        .where(Contest.is_published.is_(True))
        .order_by(Contest.start_time.desc(), Contest.id.desc())
    )
    return list(db.scalars(statement))


def get_public_contest_by_id(db: Session, contest_id: int) -> Contest | None:
    """Return one published contest with ordered problems."""
    statement = (
        select(Contest)
        .options(
            selectinload(Contest.contest_problems).selectinload(ContestProblem.problem),
            selectinload(Contest.participants).selectinload(ContestParticipant.user),
            selectinload(Contest.scoreboard_snapshots),
            selectinload(Contest.announcements),
        )
        .where(Contest.id == contest_id, Contest.is_published.is_(True))
    )
    return db.scalar(statement)


def get_contest_by_id(db: Session, contest_id: int) -> Contest | None:
    """Return one contest regardless of publication status."""
    statement = (
        select(Contest)
        .options(
            selectinload(Contest.contest_problems).selectinload(ContestProblem.problem),
            selectinload(Contest.participants).selectinload(ContestParticipant.user),
            selectinload(Contest.scoreboard_snapshots),
            selectinload(Contest.announcements),
        )
        .where(Contest.id == contest_id)
    )
    return db.scalar(statement)


def get_contest_by_slug(db: Session, slug: str) -> Contest | None:
    """Return one contest by slug."""
    return db.scalar(select(Contest).where(Contest.slug == slug))


def is_problem_in_contest(contest: Contest, problem_id: int) -> bool:
    """Check if a problem belongs to a contest."""
    return any(link.problem_id == problem_id for link in contest.contest_problems)


def is_contest_active(contest: Contest) -> bool:
    """Return whether a contest is currently accepting contest submissions."""
    now = datetime.now(timezone.utc)
    start = contest.start_time.astimezone(timezone.utc)
    end = contest.end_time.astimezone(timezone.utc)
    return contest.is_published and start <= now <= end


def is_contest_started(contest: Contest) -> bool:
    """Return whether a contest has started."""
    now = datetime.now(timezone.utc)
    start = contest.start_time.astimezone(timezone.utc)
    return contest.is_published and now >= start


def is_contest_frozen(contest: Contest) -> bool:
    """Return whether a contest scoreboard is currently frozen."""
    if contest.freeze_time is None:
        return False
    if contest.scoreboard_released_at is not None:
        return False
    now = datetime.now(timezone.utc)
    freeze_time = contest.freeze_time.astimezone(timezone.utc)
    return contest.is_published and now >= freeze_time


def is_contest_scoreboard_released(contest: Contest) -> bool:
    """Return whether a frozen contest scoreboard has already been revealed."""
    return contest.scoreboard_released_at is not None


def is_registered_for_contest(contest: Contest, user_id: int) -> bool:
    """Return whether a user has registered for a contest."""
    return any(participant.user_id == user_id for participant in contest.participants)


def register_for_contest(db: Session, contest: Contest, user: User) -> ContestParticipant:
    """Create a contest registration when missing."""
    existing = db.scalar(
        select(ContestParticipant).where(
            ContestParticipant.contest_id == contest.id,
            ContestParticipant.user_id == user.id,
        )
    )
    if existing is not None:
        return existing

    participant = ContestParticipant(contest_id=contest.id, user_id=user.id)
    db.add(participant)
    db.commit()
    db.refresh(participant)
    return participant


def unregister_for_contest(db: Session, contest: Contest, user: User) -> bool:
    """Delete one contest registration if it exists."""
    existing = db.scalar(
        select(ContestParticipant).where(
            ContestParticipant.contest_id == contest.id,
            ContestParticipant.user_id == user.id,
        )
    )
    if existing is None:
        return False

    db.delete(existing)
    db.commit()
    return True


def list_contest_participants(contest: Contest) -> list[ContestParticipant]:
    """Return contest registrations ordered by earliest registration first."""
    return sorted(contest.participants, key=lambda item: (item.created_at, item.id))


def list_contest_announcements(contest: Contest, *, include_unpublished: bool = False) -> list[ContestAnnouncement]:
    """Return contest announcements ordered newest first."""
    items = list(contest.announcements)
    if not include_unpublished:
        items = [item for item in items if item.is_published]
    return sorted(items, key=lambda item: (item.created_at, item.id), reverse=True)


def get_contest_announcement_by_id(db: Session, contest_id: int, announcement_id: int) -> ContestAnnouncement | None:
    """Return one announcement belonging to the given contest."""
    statement = select(ContestAnnouncement).where(
        ContestAnnouncement.id == announcement_id,
        ContestAnnouncement.contest_id == contest_id,
    )
    return db.scalar(statement)


def create_contest_announcement(
    db: Session,
    *,
    contest: Contest,
    title: str,
    content: str,
    is_published: bool,
) -> ContestAnnouncement:
    """Create one contest announcement."""
    announcement = ContestAnnouncement(
        contest_id=contest.id,
        title=title,
        content=content,
        is_published=is_published,
    )
    db.add(announcement)
    db.commit()
    db.refresh(announcement)
    return announcement


def update_contest_announcement(
    db: Session,
    announcement: ContestAnnouncement,
    *,
    title: str,
    content: str,
    is_published: bool,
) -> ContestAnnouncement:
    """Update one contest announcement."""
    announcement.title = title
    announcement.content = content
    announcement.is_published = is_published
    db.commit()
    db.refresh(announcement)
    return announcement


def delete_contest_announcement(db: Session, announcement: ContestAnnouncement) -> None:
    """Delete one contest announcement."""
    db.delete(announcement)
    db.commit()


def list_contest_scoreboard_snapshots(contest: Contest) -> list[ContestScoreboardSnapshot]:
    """Return stored scoreboard snapshots newest first."""
    return sorted(
        (
            item
            for item in contest.scoreboard_snapshots
            if _get_scoreboard_snapshot_kind(item) == CONTEST_SCOREBOARD_SNAPSHOT_KIND_RELEASED
        ),
        key=lambda item: (item.created_at, item.id),
        reverse=True,
    )


def get_contest_scoreboard_snapshot_by_id(
    db: Session,
    contest_id: int,
    snapshot_id: int,
) -> ContestScoreboardSnapshot | None:
    """Return one historical scoreboard snapshot by id."""
    statement = select(ContestScoreboardSnapshot).where(
        ContestScoreboardSnapshot.id == snapshot_id,
        ContestScoreboardSnapshot.contest_id == contest_id,
    )
    return db.scalar(statement)


def list_contest_submissions_for_user(db: Session, contest_id: int, user_id: int) -> list[Submission]:
    """Return one user's submissions within a contest."""
    statement = (
        select(Submission)
        .options(
            selectinload(Submission.problem),
            selectinload(Submission.contest),
            selectinload(Submission.judge_results),
            selectinload(Submission.user),
        )
        .where(Submission.contest_id == contest_id, Submission.user_id == user_id)
        .order_by(Submission.created_at.desc(), Submission.id.desc())
    )
    return list(db.scalars(statement))


def get_contest_user_solved_problem_ids(db: Session, contest_id: int, user_id: int) -> list[int]:
    """Return solved problem ids for one user inside one contest."""
    statement = (
        select(Submission.problem_id)
        .where(
            Submission.contest_id == contest_id,
            Submission.user_id == user_id,
            Submission.status == JudgeStatus.AC,
        )
        .group_by(Submission.problem_id)
    )
    return [int(problem_id) for problem_id in db.scalars(statement)]


def get_contest_user_attempted_problem_ids(db: Session, contest_id: int, user_id: int) -> list[int]:
    """Return attempted problem ids for one user inside one contest."""
    statement = (
        select(Submission.problem_id)
        .where(
            Submission.contest_id == contest_id,
            Submission.user_id == user_id,
        )
        .group_by(Submission.problem_id)
    )
    return [int(problem_id) for problem_id in db.scalars(statement)]


def get_contest_leaderboard(db: Session, contest: Contest) -> ContestLeaderboardResponse:
    """Return one contest leaderboard, using cached snapshots when safe."""
    cached = _get_cached_contest_leaderboard(contest)
    if cached is not None:
        return cached

    leaderboard = _build_contest_leaderboard(db, contest)
    _store_cached_contest_leaderboard(db, contest, leaderboard)
    return leaderboard


def _build_contest_leaderboard(db: Session, contest: Contest) -> ContestLeaderboardResponse:
    """Build a contest leaderboard from local submissions."""
    frozen = is_contest_frozen(contest)
    released = is_contest_scoreboard_released(contest)
    user_rows = db.execute(
        select(User.id, User.username, User.avatar_key)
        .join(Submission, Submission.user_id == User.id)
        .where(Submission.contest_id == contest.id)
        .group_by(User.id, User.username, User.avatar_key)
        .order_by(User.id.asc())
    ).all()

    problem_links = sorted(contest.contest_problems, key=lambda item: item.display_order)
    items: list[ContestLeaderboardEntry] = []
    freeze_cutoff = contest.freeze_time if frozen else None
    contest_start = contest.start_time.astimezone(timezone.utc)

    for row in user_rows:
        all_submissions = list(
            db.scalars(
                select(Submission)
                .options(selectinload(Submission.problem))
                .where(Submission.contest_id == contest.id, Submission.user_id == row.id)
                .order_by(Submission.created_at.asc(), Submission.id.asc())
            )
        )
        visible_submissions = (
            [
                submission
                for submission in all_submissions
                if freeze_cutoff is None or submission.created_at <= freeze_cutoff
            ]
        )
        per_problem: list[ContestLeaderboardProblemSummary] = []
        solved_count = 0
        penalty_minutes = 0
        accepted_submission_count = sum(1 for submission in visible_submissions if submission.status == JudgeStatus.AC)
        latest_accepted_at = None

        for link in problem_links:
            current_submissions = [submission for submission in all_submissions if submission.problem_id == link.problem_id]
            visible_problem_submissions = [
                submission
                for submission in current_submissions
                if freeze_cutoff is None or submission.created_at <= freeze_cutoff
            ]
            accepted_visible = next(
                (submission for submission in visible_problem_submissions if submission.status == JudgeStatus.AC),
                None,
            )
            hidden_post_freeze = bool(freeze_cutoff and any(submission.created_at > freeze_cutoff for submission in current_submissions))

            wrong_visible = 0
            for submission in visible_problem_submissions:
                if accepted_visible is not None and submission.created_at > accepted_visible.created_at:
                    break
                if submission.status == JudgeStatus.AC:
                    break
                wrong_visible += 1

            if accepted_visible is not None:
                solved_count += 1
                if latest_accepted_at is None or accepted_visible.created_at > latest_accepted_at:
                    latest_accepted_at = accepted_visible.created_at
                accepted_minutes = max(
                    0,
                    int((accepted_visible.created_at.astimezone(timezone.utc) - contest_start).total_seconds() // 60),
                )
                problem_penalty = accepted_minutes + wrong_visible * 20
                penalty_minutes += problem_penalty
                status = "AC"
                submission_count = len(visible_problem_submissions)
                accepted_at = accepted_visible.created_at
                penalty_value = problem_penalty
            elif hidden_post_freeze:
                status = "FROZEN"
                submission_count = len(visible_problem_submissions)
                accepted_at = None
                penalty_value = None
            elif visible_problem_submissions:
                status = "ATTEMPTED"
                submission_count = len(visible_problem_submissions)
                accepted_at = None
                penalty_value = None
            else:
                status = "UNTRIED"
                submission_count = 0
                accepted_at = None
                penalty_value = None

            per_problem.append(
                ContestLeaderboardProblemSummary(
                    problem_id=link.problem_id,
                    problem_title=link.problem.title,
                    problem_slug=link.problem.slug,
                    status=status,
                    submission_count=submission_count,
                    wrong_submission_count=wrong_visible,
                    accepted_at=accepted_at,
                    penalty_minutes=penalty_value,
                    frozen=status == "FROZEN",
                )
            )

        total_submission_count = len(visible_submissions)
        acceptance_rate = round((accepted_submission_count / total_submission_count) * 100, 1) if total_submission_count else 0.0
        items.append(
            ContestLeaderboardEntry(
                rank=0,
                user_id=row.id,
                username=row.username,
                avatar_key=row.avatar_key,
                solved_count=solved_count,
                accepted_submission_count=accepted_submission_count,
                total_submission_count=total_submission_count,
                acceptance_rate=acceptance_rate,
                penalty_minutes=penalty_minutes,
                latest_accepted_at=latest_accepted_at,
                problems=per_problem,
            )
        )

    items.sort(
        key=lambda item: (
            -item.solved_count,
            item.penalty_minutes,
            item.latest_accepted_at or datetime.max.replace(tzinfo=timezone.utc),
            item.user_id,
        )
    )

    ranked_items = [
        ContestLeaderboardEntry(
            **item.model_dump(exclude={"rank"}),
            rank=index,
        )
        for index, item in enumerate(items, start=1)
    ]

    return ContestLeaderboardResponse(
        contest_id=contest.id,
        contest_title=contest.title,
        is_frozen=frozen,
        is_scoreboard_released=released,
        items=ranked_items,
        generated_at=datetime.now(timezone.utc),
    )


def _get_scoreboard_snapshot_kind(snapshot: ContestScoreboardSnapshot) -> str:
    payload = snapshot.payload if isinstance(snapshot.payload, dict) else {}
    return str(payload.get("snapshot_kind") or CONTEST_SCOREBOARD_SNAPSHOT_KIND_RELEASED)


def _build_scoreboard_snapshot_payload(
    leaderboard: ContestLeaderboardResponse,
    *,
    kind: str,
    released_at: datetime | None = None,
) -> dict:
    payload = deepcopy(leaderboard.model_dump(mode="json"))
    payload["snapshot_kind"] = kind
    payload["released_at"] = released_at.isoformat() if released_at is not None else None
    return payload


def _get_latest_cache_snapshot(contest: Contest) -> ContestScoreboardSnapshot | None:
    cache_snapshots = [
        snapshot
        for snapshot in contest.scoreboard_snapshots
        if _get_scoreboard_snapshot_kind(snapshot) == CONTEST_SCOREBOARD_SNAPSHOT_KIND_CACHE
    ]
    if not cache_snapshots:
        return None
    return max(cache_snapshots, key=lambda item: (item.created_at, item.id))


def _get_cached_contest_leaderboard(contest: Contest) -> ContestLeaderboardResponse | None:
    if is_contest_scoreboard_released(contest):
        released_snapshots = list_contest_scoreboard_snapshots(contest)
        if released_snapshots:
            return ContestLeaderboardResponse.model_validate(released_snapshots[0].payload)
        return None

    latest_cache_snapshot = _get_latest_cache_snapshot(contest)
    if latest_cache_snapshot is None:
        return None

    snapshot_created_at = latest_cache_snapshot.created_at
    if snapshot_created_at.tzinfo is None:
        snapshot_created_at = snapshot_created_at.replace(tzinfo=timezone.utc)

    if snapshot_created_at < datetime.now(timezone.utc) - timedelta(seconds=max(settings.contest_leaderboard_cache_seconds, 1)):
        return None

    payload = latest_cache_snapshot.payload if isinstance(latest_cache_snapshot.payload, dict) else {}
    if bool(payload.get("is_frozen")) != is_contest_frozen(contest):
        return None
    if bool(payload.get("is_scoreboard_released")) != is_contest_scoreboard_released(contest):
        return None

    return ContestLeaderboardResponse.model_validate(payload)


def _store_cached_contest_leaderboard(db: Session, contest: Contest, leaderboard: ContestLeaderboardResponse) -> None:
    if is_contest_scoreboard_released(contest):
        return

    payload = _build_scoreboard_snapshot_payload(
        leaderboard,
        kind=CONTEST_SCOREBOARD_SNAPSHOT_KIND_CACHE,
    )
    existing = _get_latest_cache_snapshot(contest)
    now = datetime.now(timezone.utc)
    if existing is None:
        snapshot = ContestScoreboardSnapshot(
            id=_allocate_contest_scoreboard_snapshot_id(db),
            contest_id=contest.id,
            payload=payload,
            created_at=now,
        )
        db.add(snapshot)
        contest.scoreboard_snapshots.append(snapshot)
    else:
        existing.payload = payload
        existing.created_at = now
    db.commit()


def _allocate_contest_scoreboard_snapshot_id(db: Session) -> int:
    current_max = db.scalar(select(func.max(ContestScoreboardSnapshot.id)))
    return int(current_max or 0) + 1


def list_admin_contests(db: Session) -> list[Contest]:
    """Return all contests for admin management."""
    statement = (
        select(Contest)
        .options(
            selectinload(Contest.contest_problems).selectinload(ContestProblem.problem),
            selectinload(Contest.participants).selectinload(ContestParticipant.user),
            selectinload(Contest.scoreboard_snapshots),
            selectinload(Contest.announcements),
        )
        .order_by(Contest.start_time.desc(), Contest.id.desc())
    )
    return list(db.scalars(statement))


def create_contest(db: Session, payload, problems: list[Problem]) -> Contest:
    """Create a contest and attach ordered problems."""
    contest = Contest(
        title=payload.title,
        slug=payload.slug,
        description=payload.description,
        start_time=payload.start_time,
        end_time=payload.end_time,
        freeze_time=payload.freeze_time,
        scoreboard_released_at=payload.scoreboard_released_at,
        is_published=payload.is_published,
    )
    db.add(contest)
    db.flush()

    for index, problem in enumerate(problems, start=1):
        db.add(ContestProblem(contest_id=contest.id, problem_id=problem.id, display_order=index))

    db.commit()
    return get_contest_by_id(db, contest.id)


def update_contest(db: Session, contest: Contest, payload, problems: list[Problem]) -> Contest:
    """Update contest metadata and replace ordered problems."""
    contest.title = payload.title
    contest.slug = payload.slug
    contest.description = payload.description
    contest.start_time = payload.start_time
    contest.end_time = payload.end_time
    contest.freeze_time = payload.freeze_time
    contest.scoreboard_released_at = payload.scoreboard_released_at
    contest.is_published = payload.is_published

    contest.contest_problems.clear()
    db.flush()

    for index, problem in enumerate(problems, start=1):
        contest.contest_problems.append(ContestProblem(problem_id=problem.id, display_order=index))

    db.commit()
    return get_contest_by_id(db, contest.id)


def release_contest_scoreboard(db: Session, contest: Contest) -> Contest:
    """Reveal a frozen scoreboard."""
    contest.scoreboard_released_at = datetime.now(timezone.utc)
    db.commit()
    released = get_contest_by_id(db, contest.id)
    leaderboard = _build_contest_leaderboard(db, released)
    db.add(
        ContestScoreboardSnapshot(
            id=_allocate_contest_scoreboard_snapshot_id(db),
            contest_id=released.id,
            payload=_build_scoreboard_snapshot_payload(
                leaderboard,
                kind=CONTEST_SCOREBOARD_SNAPSHOT_KIND_RELEASED,
                released_at=released.scoreboard_released_at,
            ),
        )
    )
    db.commit()
    return get_contest_by_id(db, contest.id)


def relock_contest_scoreboard(db: Session, contest: Contest) -> Contest:
    """Reset scoreboard release state."""
    contest.scoreboard_released_at = None
    db.commit()
    return get_contest_by_id(db, contest.id)


def delete_contest(db: Session, contest: Contest) -> None:
    """Delete one contest."""
    db.delete(contest)
    db.commit()
