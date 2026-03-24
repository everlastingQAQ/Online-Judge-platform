from __future__ import annotations

from app.api.endpoints import judge as judge_endpoint
from app.api.endpoints.problems import read_problems
from app.core.enums import JudgeStatus
from tests.helpers import create_judge_result, create_problem, create_submission


def _stub_judge_overview_dependencies(monkeypatch) -> None:
    monkeypatch.setattr(judge_endpoint, "get_queue_length", lambda: 3)
    monkeypatch.setattr(judge_endpoint, "get_worker_heartbeat", lambda: None)
    monkeypatch.setattr(judge_endpoint, "get_failure_trend", lambda db: [{"hour": "2026-03-24T10:00:00+00:00", "count": 2}])
    monkeypatch.setattr(judge_endpoint, "get_submission_status_counts", lambda db: {"pending": 1, "running": 2, "failed": 3})
    monkeypatch.setattr(judge_endpoint, "get_failure_breakdown", lambda db: {"WA": 1, "TLE": 1, "RE": 1, "CE": 0})


def test_judge_overview_hides_failed_submissions_for_non_admin(db_session, sample_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=1, title="A", slug="a", tags_raw='["math"]')
    submission = create_submission(
        db_session,
        submission_id=1,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.RE,
    )
    create_judge_result(
        db_session,
        judge_result_id=1,
        submission_id=submission.id,
        testcase_index=1,
        status=JudgeStatus.RE,
        execution_time_ms=50,
        memory_kb=1024,
    )

    _stub_judge_overview_dependencies(monkeypatch)
    payload = judge_endpoint.read_judge_overview(current_user=sample_user, db=db_session)

    assert payload.can_view_failed_submissions is False
    assert payload.recent_failed_submissions == []


def test_judge_overview_exposes_failed_submissions_for_admin(db_session, sample_user, admin_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=2, title="B", slug="b")
    submission = create_submission(
        db_session,
        submission_id=2,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.CE,
    )
    create_judge_result(
        db_session,
        judge_result_id=2,
        submission_id=submission.id,
        testcase_index=1,
        status=JudgeStatus.CE,
        execution_time_ms=60,
        memory_kb=2048,
    )

    _stub_judge_overview_dependencies(monkeypatch)
    payload = judge_endpoint.read_judge_overview(status_filter=JudgeStatus.CE, current_user=admin_user, db=db_session)

    assert payload.can_view_failed_submissions is True
    assert len(payload.recent_failed_submissions) == 1
    assert payload.recent_failed_submissions[0].id == submission.id


def test_problems_endpoint_returns_solved_flags_tags_and_pagination(db_session, sample_user) -> None:
    solved_problem = create_problem(
        db_session,
        problem_id=10,
        title="Shortest Path",
        slug="shortest-path",
        tags_raw='["graph","dijkstra"]',
    )
    create_problem(
        db_session,
        problem_id=11,
        title="Math Basics",
        slug="math-basics",
        tags_raw='["math"]',
    )
    create_submission(
        db_session,
        submission_id=10,
        user_id=sample_user.id,
        problem_id=solved_problem.id,
        status=JudgeStatus.AC,
    )

    payload = read_problems(
        q=None,
        difficulty=None,
        tag="graph",
        solved=None,
        page=1,
        page_size=5,
        db=db_session,
        current_user=sample_user,
    )

    assert payload.total == 1
    assert payload.items[0].slug == "shortest-path"
    assert payload.items[0].is_solved is True
    assert payload.available_tags == ["dijkstra", "graph", "math"]
