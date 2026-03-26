"""Public contest endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, get_optional_current_user
from app.core.roles import is_admin_user
from app.models.user import User
from app.schemas.contest import ContestLeaderboardResponse, ContestListItem, ContestParticipantRead, ContestRead, ContestRegistrationRead
from app.schemas.problem import ProblemListItem
from app.schemas.submission import SubmissionRead
from app.services.contest_service import (
    get_contest_leaderboard,
    get_contest_user_attempted_problem_ids,
    get_contest_user_solved_problem_ids,
    get_public_contest_by_id,
    is_contest_active,
    is_contest_started,
    is_contest_frozen,
    is_contest_scoreboard_released,
    is_registered_for_contest,
    list_contest_announcements,
    list_contest_participants,
    list_contest_submissions_for_user,
    list_public_contests,
    register_for_contest,
    unregister_for_contest,
)

router = APIRouter(prefix="/contests", tags=["contests"])


@router.get("", response_model=list[ContestListItem])
def read_contests(db: Session = Depends(get_db)) -> list[ContestListItem]:
    """Return all published contests."""
    contests = list_public_contests(db)
    return [
        ContestListItem(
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


@router.get("/{contest_id}", response_model=ContestRead)
def read_contest(
    contest_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_optional_current_user),
) -> ContestRead:
    """Return one published contest with ordered problems."""
    contest = get_public_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    registered = is_registered_for_contest(contest, current_user.id) if current_user is not None else False
    solved_problem_ids = get_contest_user_solved_problem_ids(db, contest.id, current_user.id) if current_user is not None else []
    attempted_problem_ids = get_contest_user_attempted_problem_ids(db, contest.id, current_user.id) if current_user is not None else []
    problems_visible = is_contest_started(contest)

    return ContestRead(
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
        problems=[ProblemListItem.model_validate(item.problem) for item in contest.contest_problems] if problems_visible else [],
        participants=[
            ContestParticipantRead(
                user_id=participant.user_id,
                username=participant.user.username if participant.user is not None else f"User #{participant.user_id}",
                registered_at=participant.created_at,
            )
            for participant in list_contest_participants(contest)
        ],
        announcements=[
            {
                "id": item.id,
                "title": item.title,
                "content": item.content,
                "is_published": item.is_published,
                "created_at": item.created_at,
                "updated_at": item.updated_at,
            }
            for item in list_contest_announcements(contest)
        ],
        is_registered=registered,
        is_frozen=is_contest_frozen(contest),
        is_scoreboard_released=is_contest_scoreboard_released(contest),
        my_solved_problem_ids=solved_problem_ids,
        my_attempted_problem_ids=attempted_problem_ids,
    )


@router.get("/{contest_id}/leaderboard", response_model=ContestLeaderboardResponse)
def read_contest_leaderboard(contest_id: int, db: Session = Depends(get_db)) -> ContestLeaderboardResponse:
    """Return one contest leaderboard."""
    contest = get_public_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    return get_contest_leaderboard(db, contest)


@router.post("/{contest_id}/register", response_model=ContestRegistrationRead, status_code=status.HTTP_201_CREATED)
def register_contest(
    contest_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ContestRegistrationRead:
    """Register the current user for a contest."""
    contest = get_public_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")

    participant = register_for_contest(db, contest, current_user)
    return ContestRegistrationRead(
        contest_id=participant.contest_id,
        user_id=participant.user_id,
        registered_at=participant.created_at,
    )


@router.delete("/{contest_id}/register", status_code=status.HTTP_204_NO_CONTENT)
def unregister_contest(
    contest_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Cancel current user's contest registration before the contest starts."""
    contest = get_public_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")
    if is_contest_started(contest) and not is_admin_user(current_user):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Contest has already started")

    removed = unregister_for_contest(db, contest, current_user)
    if not removed:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registration not found")


@router.get("/{contest_id}/my-submissions", response_model=list[SubmissionRead])
def read_my_contest_submissions(
    contest_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SubmissionRead]:
    """Return current user's submissions inside one contest."""
    contest = get_public_contest_by_id(db, contest_id)
    if contest is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Contest not found")
    if is_contest_active(contest) and not is_registered_for_contest(contest, current_user.id):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Please register for the contest first")

    submissions = list_contest_submissions_for_user(db, contest_id, current_user.id)
    return [SubmissionRead.model_validate(submission) for submission in submissions]
