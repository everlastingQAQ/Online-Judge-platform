"""Admin contest management endpoints."""

import json

from fastapi import APIRouter, Depends, HTTPException, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin_user, get_db
from app.models.problem import Problem
from app.models.user import User
from app.schemas.contest import (
    AdminContestDetail,
    AdminContestListItem,
    ContestAnnouncementCreate,
    ContestAnnouncementRead,
    ContestAnnouncementUpdate,
    ContestCreate,
    ContestLeaderboardResponse,
    ContestParticipantRead,
    ContestProblemRead,
    ContestScoreboardSnapshotListItem,
    ContestUpdate,
)
from app.schemas.problem import ProblemListItem
from app.services.contest_service import (
    create_contest,
    create_contest_announcement,
    delete_contest,
    delete_contest_announcement,
    get_contest_by_id,
    get_contest_announcement_by_id,
    get_contest_leaderboard,
    get_contest_by_slug,
    get_contest_scoreboard_snapshot_by_id,
    list_contest_announcements,
    list_contest_participants,
    list_contest_scoreboard_snapshots,
    list_admin_contests,
    release_contest_scoreboard,
    relock_contest_scoreboard,
    update_contest,
    update_contest_announcement,
)

router = APIRouter(prefix="/admin/contests", tags=["admin-contests"])


class ContestBulkDeletePayload(BaseModel):
    """Bulk delete payload for contests."""

    ids: list[int] = Field(default_factory=list)


def _load_problems_for_payload(db: Session, problem_ids: list[int]) -> list[Problem]:
    """Load ordered problem instances referenced by the admin payload."""
    if not problem_ids:
        return []

    problems = list(db.scalars(select(Problem).where(Problem.id.in_(problem_ids))))
    problem_map = {problem.id: problem for problem in problems}
    ordered = [problem_map[problem_id] for problem_id in problem_ids if problem_id in problem_map]
    if len(ordered) != len(problem_ids):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="One or more problems do not exist")
    return ordered


def _serialize_admin_contest(contest) -> AdminContestDetail:
    """Convert one ORM contest to the admin response schema."""
    return AdminContestDetail(
        id=contest.id,
        title=contest.title,
        slug=contest.slug,
        description=contest.description,
        start_time=contest.start_time,
        end_time=contest.end_time,
        freeze_time=contest.freeze_time,
        scoreboard_released_at=contest.scoreboard_released_at,
        is_published=contest.is_published,
        created_at=contest.created_at,
        problem_count=len(contest.contest_problems),
        participant_count=len(contest.participants),
        problems=[
            ContestProblemRead(
                id=item.id,
                display_order=item.display_order,
                problem=ProblemListItem.model_validate(item.problem),
            )
            for item in contest.contest_problems
        ],
        participants=[
            ContestParticipantRead(
                user_id=participant.user_id,
                username=participant.user.username if participant.user is not None else f"User #{participant.user_id}",
                registered_at=participant.created_at,
            )
            for participant in list_contest_participants(contest)
        ],
        announcements=[
            ContestAnnouncementRead.model_validate(item)
            for item in list_contest_announcements(contest, include_unpublished=True)
        ],
        scoreboard_snapshots=[
            ContestScoreboardSnapshotListItem(
                id=snapshot.id,
                created_at=snapshot.created_at,
                generated_at=snapshot.payload.get("generated_at"),
                released_at=contest.scoreboard_released_at,
            )
            for snapshot in list_contest_scoreboard_snapshots(contest)
        ],
    )


@router.get("", response_model=list[AdminContestListItem])
def read_admin_contests(
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> list[AdminContestListItem]:
    """Return all contests for admin management."""
    contests = list_admin_contests(db)
    return [
        AdminContestListItem(
            id=contest.id,
            title=contest.title,
            slug=contest.slug,
            description=contest.description,
            start_time=contest.start_time,
            end_time=contest.end_time,
            freeze_time=contest.freeze_time,
            scoreboard_released_at=contest.scoreboard_released_at,
            is_published=contest.is_published,
            created_at=contest.created_at,
            problem_count=len(contest.contest_problems),
            participant_count=len(contest.participants),
        )
        for contest in contests
    ]


@router.post("", response_model=AdminContestDetail, status_code=status.HTTP_201_CREATED)
def create_admin_contest(
    payload: ContestCreate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminContestDetail:
    """Create one contest."""
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest end_time must be after start_time")
    if payload.freeze_time is not None and not (payload.start_time < payload.freeze_time < payload.end_time):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest freeze_time must be between start_time and end_time")

    existing = get_contest_by_slug(db, payload.slug)
    if existing is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest slug already exists")

    problems = _load_problems_for_payload(db, payload.problem_ids)
    contest = create_contest(db, payload, problems)
    return _serialize_admin_contest(contest)


@router.get("/{contest_id}", response_model=AdminContestDetail)
def read_admin_contest(
    contest_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminContestDetail:
    """Return one contest for editing."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    return _serialize_admin_contest(contest)


@router.get("/{contest_id}/leaderboard", response_model=ContestLeaderboardResponse)
def read_admin_contest_leaderboard(
    contest_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> ContestLeaderboardResponse:
    """Return one contest leaderboard for admin preview."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    return get_contest_leaderboard(db, contest)


@router.post("/{contest_id}/announcements", response_model=ContestAnnouncementRead, status_code=status.HTTP_201_CREATED)
def create_admin_contest_announcement(
    contest_id: int,
    payload: ContestAnnouncementCreate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> ContestAnnouncementRead:
    """Create one contest announcement."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    announcement = create_contest_announcement(
        db,
        contest=contest,
        title=payload.title,
        content=payload.content,
        is_published=payload.is_published,
    )
    return ContestAnnouncementRead.model_validate(announcement)


@router.put("/{contest_id}/announcements/{announcement_id}", response_model=ContestAnnouncementRead)
def update_admin_contest_announcement(
    contest_id: int,
    announcement_id: int,
    payload: ContestAnnouncementUpdate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> ContestAnnouncementRead:
    """Update one contest announcement."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    announcement = get_contest_announcement_by_id(db, contest.id, announcement_id)
    if announcement is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Announcement not found")

    updated = update_contest_announcement(
        db,
        announcement,
        title=payload.title,
        content=payload.content,
        is_published=payload.is_published,
    )
    return ContestAnnouncementRead.model_validate(updated)


@router.delete("/{contest_id}/announcements/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admin_contest_announcement(
    contest_id: int,
    announcement_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete one contest announcement."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    announcement = get_contest_announcement_by_id(db, contest.id, announcement_id)
    if announcement is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Announcement not found")

    delete_contest_announcement(db, announcement)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.put("/{contest_id}", response_model=AdminContestDetail)
def update_admin_contest(
    contest_id: int,
    payload: ContestUpdate,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminContestDetail:
    """Update one contest and replace ordered problems."""
    if payload.end_time <= payload.start_time:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest end_time must be after start_time")
    if payload.freeze_time is not None and not (payload.start_time < payload.freeze_time < payload.end_time):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest freeze_time must be between start_time and end_time")

    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    existing = get_contest_by_slug(db, payload.slug)
    if existing is not None and existing.id != contest_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest slug already exists")

    problems = _load_problems_for_payload(db, payload.problem_ids)
    updated = update_contest(db, contest, payload, problems)
    return _serialize_admin_contest(updated)


@router.post("/{contest_id}/release-scoreboard", response_model=AdminContestDetail)
def release_admin_contest_scoreboard(
    contest_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminContestDetail:
    """Reveal a frozen contest scoreboard."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    released = release_contest_scoreboard(db, contest)
    return _serialize_admin_contest(released)


@router.get("/{contest_id}/participants/export")
def export_admin_contest_participants(
    contest_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Export one contest registration list as JSON."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    payload = {
        "contest": {
            "id": contest.id,
            "title": contest.title,
            "slug": contest.slug,
        },
        "participant_count": len(contest.participants),
        "participants": [
            {
                "user_id": participant.user_id,
                "username": participant.user.username if participant.user is not None else f"User #{participant.user_id}",
                "registered_at": participant.created_at.isoformat(),
            }
            for participant in list_contest_participants(contest)
        ],
    }
    headers = {
        "Content-Disposition": f'attachment; filename="contest-{contest.id}-participants.json"',
    }
    return Response(content=json.dumps(payload, ensure_ascii=False, indent=2), media_type="application/json", headers=headers)


@router.get("/{contest_id}/scoreboard-snapshots/{snapshot_id}/export")
def export_admin_contest_scoreboard_snapshot(
    contest_id: int,
    snapshot_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Export one historical scoreboard snapshot as JSON."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    snapshot = get_contest_scoreboard_snapshot_by_id(db, contest_id, snapshot_id)
    if snapshot is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scoreboard snapshot not found")

    headers = {
        "Content-Disposition": f'attachment; filename="contest-{contest.id}-scoreboard-snapshot-{snapshot.id}.json"',
    }
    return Response(
        content=json.dumps(snapshot.payload, ensure_ascii=False, indent=2),
        media_type="application/json",
        headers=headers,
    )


@router.get("/{contest_id}/scoreboard-snapshots/{snapshot_id}")
def read_admin_contest_scoreboard_snapshot(
    contest_id: int,
    snapshot_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Return one historical scoreboard snapshot payload."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    snapshot = get_contest_scoreboard_snapshot_by_id(db, contest_id, snapshot_id)
    if snapshot is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Scoreboard snapshot not found")

    return snapshot.payload


@router.post("/{contest_id}/relock-scoreboard", response_model=AdminContestDetail)
def relock_admin_contest_scoreboard(
    contest_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> AdminContestDetail:
    """Reset a contest scoreboard to frozen mode."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    relocked = relock_contest_scoreboard(db, contest)
    return _serialize_admin_contest(relocked)


@router.delete("/{contest_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_admin_contest(
    contest_id: int,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
) -> Response:
    """Delete one contest."""
    contest = get_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    delete_contest(db, contest)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/bulk-delete")
def bulk_delete_admin_contests(
    payload: ContestBulkDeletePayload,
    _: User = Depends(get_current_admin_user),
    db: Session = Depends(get_db),
):
    """Delete many contests."""
    ids = [contest_id for contest_id in dict.fromkeys(payload.ids) if contest_id > 0]
    if not ids:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="未选择比赛")

    deleted_ids: list[int] = []
    for contest_id in ids:
        contest = get_contest_by_id(db, contest_id)
        if contest is None:
            continue
        delete_contest(db, contest)
        deleted_ids.append(contest_id)

    return {"deleted_ids": deleted_ids, "deleted_count": len(deleted_ids)}
