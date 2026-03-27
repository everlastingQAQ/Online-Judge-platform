from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.core.enums import JudgeStatus
from app.models import User
from app.services.leaderboard_service import get_leaderboard
from tests.helpers import create_problem, create_submission


def test_leaderboard_ranks_by_solved_then_acceptance_then_recent_30d_submission_count(db_session, sample_user) -> None:
    now = datetime.now(timezone.utc)

    bob = User(
        id=2,
        username="bob",
        email="bob@example.com",
        avatar_key="Steve",
        password_hash="hash",
        role="user",
        is_super_admin=False,
        is_active=True,
    )
    carol = User(
        id=3,
        username="carol",
        email="carol@example.com",
        avatar_key="Alex",
        password_hash="hash",
        role="user",
        is_super_admin=False,
        is_active=True,
    )
    db_session.add_all([bob, carol])
    db_session.commit()

    create_problem(db_session, problem_id=101, title="A", slug="a")
    create_problem(db_session, problem_id=102, title="B", slug="b")
    create_problem(db_session, problem_id=103, title="C", slug="c")
    create_problem(db_session, problem_id=104, title="D", slug="d")

    create_submission(
        db_session,
        submission_id=101,
        user_id=sample_user.id,
        problem_id=101,
        status=JudgeStatus.AC,
        created_at=now - timedelta(days=3),
    )
    create_submission(
        db_session,
        submission_id=102,
        user_id=sample_user.id,
        problem_id=102,
        status=JudgeStatus.AC,
        created_at=now - timedelta(days=2),
    )
    create_submission(
        db_session,
        submission_id=103,
        user_id=sample_user.id,
        problem_id=103,
        status=JudgeStatus.WA,
        created_at=now - timedelta(days=1),
    )

    create_submission(
        db_session,
        submission_id=201,
        user_id=bob.id,
        problem_id=101,
        status=JudgeStatus.AC,
        created_at=now - timedelta(days=3),
    )
    create_submission(
        db_session,
        submission_id=202,
        user_id=bob.id,
        problem_id=102,
        status=JudgeStatus.AC,
        created_at=now - timedelta(days=2),
    )
    create_submission(
        db_session,
        submission_id=203,
        user_id=bob.id,
        problem_id=103,
        status=JudgeStatus.WA,
        created_at=now - timedelta(days=1),
    )
    create_submission(
        db_session,
        submission_id=204,
        user_id=bob.id,
        problem_id=104,
        status=JudgeStatus.WA,
        created_at=now - timedelta(hours=12),
    )

    create_submission(
        db_session,
        submission_id=301,
        user_id=carol.id,
        problem_id=101,
        status=JudgeStatus.AC,
        created_at=now - timedelta(days=29),
    )
    create_submission(
        db_session,
        submission_id=302,
        user_id=carol.id,
        problem_id=102,
        status=JudgeStatus.AC,
        created_at=now - timedelta(days=28),
    )
    create_submission(
        db_session,
        submission_id=303,
        user_id=carol.id,
        problem_id=103,
        status=JudgeStatus.WA,
        created_at=now - timedelta(days=27),
    )
    create_submission(
        db_session,
        submission_id=304,
        user_id=carol.id,
        problem_id=104,
        status=JudgeStatus.WA,
        created_at=now - timedelta(days=40),
    )

    leaderboard = get_leaderboard(db_session)

    assert [item.username for item in leaderboard.items] == ["alice", "bob", "carol"]
    assert [item.rank for item in leaderboard.items] == [1, 2, 3]
    assert leaderboard.items[0].accepted_problem_count == leaderboard.items[1].accepted_problem_count == 2
    assert leaderboard.items[0].acceptance_rate == 66.7
    assert leaderboard.items[1].acceptance_rate == 50.0
    assert leaderboard.items[1].recent_30d_submission_count > leaderboard.items[2].recent_30d_submission_count
