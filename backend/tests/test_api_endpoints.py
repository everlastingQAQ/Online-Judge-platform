from __future__ import annotations

from datetime import timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.api.endpoints import admin_judge as admin_judge_endpoint
from app.api.endpoints import judge as judge_endpoint
from app.api.endpoints.auth import change_current_user_username
from app.api.endpoints.contests import read_contest, unregister_contest
from app.api.endpoints.problems import read_problems
from app.core.enums import JudgeStatus
from tests.helpers import (
    attach_problem_to_contest,
    create_contest,
    create_contest_announcement,
    create_contest_participant,
    create_judge_result,
    create_problem,
    create_submission,
)


def _stub_judge_overview_dependencies(monkeypatch) -> None:
    monkeypatch.setattr(judge_endpoint, "get_queue_length", lambda: 3)
    monkeypatch.setattr(judge_endpoint, "get_worker_heartbeat", lambda: None)
    monkeypatch.setattr(judge_endpoint, "get_accepted_trend", lambda db: [{"hour": "2026-03-24T10:00:00+00:00", "count": 4}])
    monkeypatch.setattr(judge_endpoint, "get_wrong_answer_trend", lambda db: [{"hour": "2026-03-24T10:00:00+00:00", "count": 2}])
    monkeypatch.setattr(judge_endpoint, "get_submission_status_counts", lambda db: {"accepted": 5, "pending": 1, "running": 2, "failed": 3})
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
    assert payload.accepted_count == 5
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
        source="图论专题",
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
    assert payload.items[0].source == "图论专题"
    assert payload.items[0].is_solved is True
    assert payload.available_tags == ["dijkstra", "graph", "math"]


def test_change_current_user_username_updates_user(db_session, sample_user, monkeypatch) -> None:
    monkeypatch.setitem(change_current_user_username.__globals__, "validate_user_password", lambda user, plain_password: True)
    payload = SimpleNamespace(username="alice-renamed", current_password="ignored")

    result = change_current_user_username(payload=payload, db=db_session, current_user=sample_user)

    assert result.username == "alice-renamed"


def test_change_current_user_username_rejects_duplicates(db_session, sample_user, admin_user, monkeypatch) -> None:
    monkeypatch.setitem(change_current_user_username.__globals__, "validate_user_password", lambda user, plain_password: True)
    payload = SimpleNamespace(username=admin_user.username, current_password="ignored")

    with pytest.raises(HTTPException) as exc_info:
        change_current_user_username(payload=payload, db=db_session, current_user=sample_user)

    assert getattr(exc_info.value, "detail", "") == "Username already exists"


def test_public_contest_detail_only_returns_published_announcements(db_session, sample_user) -> None:
    problem = create_problem(db_session, problem_id=31, title="Contest Problem", slug="contest-problem")
    contest = create_contest(db_session, contest_id=31)
    attach_problem_to_contest(db_session, link_id=31, contest_id=contest.id, problem_id=problem.id, display_order=1)
    create_contest_announcement(
        db_session,
        announcement_id=31,
        contest_id=contest.id,
        title="公开公告",
        content="visible",
        is_published=True,
    )
    create_contest_announcement(
        db_session,
        announcement_id=32,
        contest_id=contest.id,
        title="草稿公告",
        content="hidden",
        is_published=False,
    )

    payload = read_contest(contest_id=contest.id, db=db_session, current_user=sample_user)

    assert [item.title for item in payload.announcements] == ["公开公告"]


def test_public_contest_detail_hides_problems_before_start(db_session, sample_user) -> None:
    problem = create_problem(db_session, problem_id=33, title="Future Contest Problem", slug="future-contest-problem")
    contest = create_contest(db_session, contest_id=33)
    contest.start_time = contest.start_time + timedelta(days=2)
    contest.end_time = contest.end_time + timedelta(days=2)
    db_session.add(contest)
    db_session.commit()
    attach_problem_to_contest(db_session, link_id=33, contest_id=contest.id, problem_id=problem.id, display_order=1)

    payload = read_contest(contest_id=contest.id, db=db_session, current_user=sample_user)

    assert payload.problem_count == 1
    assert payload.problems == []


def test_unregister_contest_removes_registration_before_start(db_session, sample_user) -> None:
    contest = create_contest(db_session, contest_id=34)
    contest.start_time = contest.start_time + timedelta(days=2)
    contest.end_time = contest.end_time + timedelta(days=2)
    db_session.add(contest)
    db_session.commit()
    create_contest_participant(db_session, participant_id=34, contest_id=contest.id, user_id=sample_user.id)

    unregister_contest(contest_id=contest.id, current_user=sample_user, db=db_session)
    refreshed = read_contest(contest_id=contest.id, db=db_session, current_user=sample_user)

    assert refreshed.is_registered is False
    assert refreshed.participant_count == 0


def test_admin_rejudge_problem_requeues_finished_submissions_only(db_session, sample_user, admin_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=41, title="Rejudge Problem", slug="rejudge-problem")
    done_submission = create_submission(
        db_session,
        submission_id=41,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.WA,
    )
    running_submission = create_submission(
        db_session,
        submission_id=42,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.RUNNING,
    )
    create_judge_result(
        db_session,
        judge_result_id=41,
        submission_id=done_submission.id,
        testcase_index=1,
        status=JudgeStatus.WA,
        execution_time_ms=30,
        memory_kb=512,
    )
    queued = []
    monkeypatch.setattr(admin_judge_endpoint, "rejudge_submissions", lambda db, **kwargs: (2, [done_submission.id], [f"#{running_submission.id}: Submission is already pending or running"]))

    payload = admin_judge_endpoint.rejudge_problem_submissions(
        problem_id=problem.id,
        payload=SimpleNamespace(status=None),
        _=admin_user,
        db=db_session,
    )

    assert payload.matched_count == 2
    assert payload.queued_count == 1
    assert payload.rejected_count == 1
