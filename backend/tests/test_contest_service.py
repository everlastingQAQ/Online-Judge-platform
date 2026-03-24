from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.core.enums import JudgeStatus
from app.models.user import User
from app.services.contest_service import get_contest_by_id, get_contest_leaderboard
from tests.helpers import attach_problem_to_contest, create_contest, create_problem, create_submission


def test_contest_leaderboard_ranks_by_solved_then_penalty(db_session, sample_user) -> None:
    contest = create_contest(db_session, contest_id=1)
    problem_a = create_problem(db_session, problem_id=101, title="A", slug="a")
    problem_b = create_problem(db_session, problem_id=102, title="B", slug="b")
    attach_problem_to_contest(db_session, link_id=1, contest_id=contest.id, problem_id=problem_a.id, display_order=1)
    attach_problem_to_contest(db_session, link_id=2, contest_id=contest.id, problem_id=problem_b.id, display_order=2)

    bob = User(id=2, username="bob", email="bob@example.com", password_hash="hash", role="user", is_active=True)
    db_session.add(bob)
    db_session.commit()

    start = contest.start_time
    create_submission(
        db_session,
        submission_id=1,
        user_id=1,
        problem_id=problem_a.id,
        contest_id=contest.id,
        status=JudgeStatus.WA,
        created_at=start + timedelta(minutes=10),
    )
    create_submission(
        db_session,
        submission_id=2,
        user_id=1,
        problem_id=problem_a.id,
        contest_id=contest.id,
        status=JudgeStatus.AC,
        created_at=start + timedelta(minutes=20),
    )
    create_submission(
        db_session,
        submission_id=3,
        user_id=2,
        problem_id=problem_a.id,
        contest_id=contest.id,
        status=JudgeStatus.AC,
        created_at=start + timedelta(minutes=15),
    )

    db_session.expire_all()
    loaded_contest = get_contest_by_id(db_session, contest.id)
    leaderboard = get_contest_leaderboard(db_session, loaded_contest)

    assert [item.username for item in leaderboard.items] == ["bob", "alice"]
    assert leaderboard.items[0].rank == 1
    assert leaderboard.items[0].penalty_minutes <= leaderboard.items[1].penalty_minutes
    assert leaderboard.items[0].problems[0].status == "AC"
    assert leaderboard.items[0].problems[1].status == "UNTRIED"


def test_contest_leaderboard_marks_post_freeze_activity_as_frozen_until_release(db_session, sample_user) -> None:
    contest = create_contest(db_session, contest_id=2, freeze_offset_minutes=-30, released=False)
    problem = create_problem(db_session, problem_id=201, title="A", slug="frozen-a")
    attach_problem_to_contest(db_session, link_id=3, contest_id=contest.id, problem_id=problem.id, display_order=1)

    freeze_time = contest.freeze_time
    create_submission(
        db_session,
        submission_id=4,
        user_id=1,
        problem_id=problem.id,
        contest_id=contest.id,
        status=JudgeStatus.WA,
        created_at=freeze_time + timedelta(hours=1),
    )

    db_session.expire_all()
    loaded_contest = get_contest_by_id(db_session, contest.id)
    leaderboard = get_contest_leaderboard(db_session, loaded_contest)

    assert leaderboard.is_frozen is True
    assert leaderboard.items[0].problems[0].status == "FROZEN"


def test_contest_leaderboard_shows_post_freeze_results_after_release(db_session, sample_user) -> None:
    contest = create_contest(db_session, contest_id=3, freeze_offset_minutes=-30, released=True)
    problem = create_problem(db_session, problem_id=301, title="A", slug="released-a")
    attach_problem_to_contest(db_session, link_id=4, contest_id=contest.id, problem_id=problem.id, display_order=1)

    now = datetime.now(timezone.utc)
    create_submission(
        db_session,
        submission_id=5,
        user_id=1,
        problem_id=problem.id,
        contest_id=contest.id,
        status=JudgeStatus.AC,
        created_at=now - timedelta(minutes=5),
    )

    db_session.expire_all()
    loaded_contest = get_contest_by_id(db_session, contest.id)
    leaderboard = get_contest_leaderboard(db_session, loaded_contest)

    assert leaderboard.is_scoreboard_released is True
    assert leaderboard.items[0].problems[0].status == "AC"
