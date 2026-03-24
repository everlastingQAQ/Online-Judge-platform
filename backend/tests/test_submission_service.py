from __future__ import annotations

from app.core.enums import JudgeStatus
from app.services import submission_service
from app.services.submission_service import (
    list_submissions,
    list_submissions_for_user,
    retry_submission,
)
from tests.helpers import create_judge_result, create_problem, create_submission


def test_retry_submission_resets_failed_submission_and_enqueues(db_session, sample_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=1, title="A", slug="a")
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
        execution_time_ms=100,
        memory_kb=2048,
    )

    queued: list[tuple[int, int]] = []
    monkeypatch.setattr(submission_service, "enqueue_submission", lambda submission_id, attempt=1: queued.append((submission_id, attempt)))

    retried = retry_submission(db_session, submission.id)
    db_session.refresh(retried)

    assert retried.status == JudgeStatus.PENDING
    assert queued == [(submission.id, 1)]
    assert retried.judge_results == []


def test_list_submissions_filters_and_paginates(db_session, sample_user, admin_user) -> None:
    problem_a = create_problem(db_session, problem_id=11, title="A Plus B", slug="a-plus-b")
    problem_b = create_problem(db_session, problem_id=12, title="Graph", slug="graph")

    create_submission(
        db_session,
        submission_id=1,
        user_id=sample_user.id,
        problem_id=problem_a.id,
        status=JudgeStatus.AC,
    )
    create_submission(
        db_session,
        submission_id=2,
        user_id=sample_user.id,
        problem_id=problem_b.id,
        status=JudgeStatus.WA,
        contest_id=5,
    )
    create_submission(
        db_session,
        submission_id=3,
        user_id=admin_user.id,
        problem_id=problem_b.id,
        status=JudgeStatus.TLE,
    )

    global_items, total = list_submissions(db_session, status=JudgeStatus.WA, page=1, page_size=10)
    assert total == 1
    assert [item.id for item in global_items] == [2]

    search_items, search_total = list_submissions(db_session, query="graph", page=1, page_size=10)
    assert search_total == 2
    assert {item.id for item in search_items} == {2, 3}

    practice_items, practice_total = list_submissions(db_session, contest_id=-1, page=1, page_size=10)
    assert practice_total == 2
    assert {item.id for item in practice_items} == {1, 3}

    my_items, my_total = list_submissions_for_user(db_session, sample_user.id, page=1, page_size=1)
    assert my_total == 2
    assert len(my_items) == 1
    assert my_items[0].user_id == sample_user.id
