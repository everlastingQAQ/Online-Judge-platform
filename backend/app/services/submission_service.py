"""Submission service layer."""

import time
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.enums import JudgeStatus
from app.core.config import settings
from app.db.session import SessionLocal
from app.models.judge_result import JudgeResult
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.test_case import TestCase
from app.models.user import User
from app.schemas.submission import SubmissionCreate
from app.services.domjudge_service import run_domjudge_judge
from app.services.judge_queue_service import enqueue_submission, get_queued_submission_ids


def create_submission(db: Session, user_id: int, payload: SubmissionCreate) -> Submission:
    """Persist a new submission with initial pending status."""
    submission = Submission(
        user_id=user_id,
        problem_id=payload.problem_id,
        contest_id=payload.contest_id,
        language=payload.language,
        source_code=payload.source_code,
        status=JudgeStatus.PENDING,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission


def run_fake_judge(submission_id: int) -> None:
    """Simulate a stable demo judge lifecycle in the background.

    This implementation intentionally does not execute user code.
    It only updates submission and judge result rows so the product
    can demonstrate a complete end-to-end submission flow.
    """
    time.sleep(2)
    _update_submission_status(submission_id, JudgeStatus.RUNNING)

    time.sleep(2)
    _finalize_fake_judge(submission_id)


def _update_submission_status(submission_id: int, status: JudgeStatus) -> None:
    """Update one submission status using an isolated DB session."""
    db = SessionLocal()
    try:
        submission = db.get(Submission, submission_id)
        if submission is None:
            return

        submission.status = status
        db.commit()
    finally:
        db.close()


def _finalize_fake_judge(submission_id: int) -> None:
    """Write final demo verdict and at least one testcase result."""
    db = SessionLocal()
    try:
        submission = db.get(Submission, submission_id)
        if submission is None:
            return

        final_status = _decide_fake_status(submission.source_code)
        submission.status = final_status

        # Keep the demo deterministic if the same background task reruns.
        db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission_id))

        testcase_count = db.query(TestCase).filter(TestCase.problem_id == submission.problem_id).count()
        result_count = max(1, testcase_count)

        for index in range(1, result_count + 1):
            db.add(
                JudgeResult(
                    submission_id=submission_id,
                    testcase_index=index,
                    status=final_status,
                    execution_time_ms=120 if final_status == JudgeStatus.AC else 150,
                    memory_kb=2048,
                    stdout="Demo output matched." if final_status == JudgeStatus.AC else "Demo output mismatch.",
                    stderr="" if final_status == JudgeStatus.AC else "Demo judge marked this submission as wrong answer.",
                )
            )

        db.commit()
    finally:
        db.close()


def _decide_fake_status(source_code: str) -> JudgeStatus:
    """Return a deterministic fake verdict for demo use.

    By default the demo returns AC. If the source code contains the marker
    `demo_wa`, the fake judge returns WA so both success and failure paths
    can be shown during a presentation.
    """
    if "demo_wa" in source_code.lower():
        return JudgeStatus.WA

    return JudgeStatus.AC


def run_submission_pipeline(submission_id: int) -> None:
    """Dispatch a submission to the configured judging backend."""
    if settings.judge_backend == "domjudge" or settings.domjudge_enabled:
        run_domjudge_judge(submission_id)
        return

    if settings.judge_backend == "fake":
        run_fake_judge(submission_id)
        return

    enqueue_submission(submission_id)


def recover_unfinished_submissions() -> int:
    """Requeue pending/running submissions that were left behind after restart."""
    db = SessionLocal()
    try:
        queued_ids = get_queued_submission_ids()
        submissions = list(
            db.scalars(
                select(Submission)
                .where(Submission.status.in_((JudgeStatus.PENDING, JudgeStatus.RUNNING)))
                .order_by(Submission.created_at.asc(), Submission.id.asc())
            )
        )

        recovered_count = 0
        for submission in submissions:
            if submission.id in queued_ids:
                continue

            if submission.status == JudgeStatus.RUNNING:
                submission.status = JudgeStatus.PENDING

            enqueue_submission(submission.id)
            recovered_count += 1

        if recovered_count:
            db.commit()
        else:
            db.rollback()
        return recovered_count
    finally:
        db.close()


def mark_submission_dispatch_failed(submission_id: int, message: str) -> None:
    """Persist a queue or dispatch failure on the submission itself."""
    db = SessionLocal()
    try:
        submission = db.get(Submission, submission_id)
        if submission is None:
            return

        submission.status = JudgeStatus.RE
        db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission_id))
        db.add(
            JudgeResult(
                submission_id=submission_id,
                testcase_index=1,
                status=JudgeStatus.RE,
                execution_time_ms=None,
                memory_kb=None,
                stdout=None,
                stderr=message,
            )
        )
        db.commit()
    finally:
        db.close()


def get_submission_by_id_for_worker(db: Session, submission_id: int) -> Submission | None:
    """Load one submission with the relations the worker needs."""
    statement = (
        select(Submission)
        .options(selectinload(Submission.problem), selectinload(Submission.contest))
        .where(Submission.id == submission_id)
    )
    return db.scalar(statement)


def list_test_cases_for_problem(db: Session, problem_id: int) -> list[TestCase]:
    """Return ordered testcases for the given problem."""
    statement = select(TestCase).where(TestCase.problem_id == problem_id).order_by(TestCase.id.asc())
    return list(db.scalars(statement))


def get_submission_by_id(db: Session, submission_id: int) -> Submission | None:
    """Load one submission together with its judge results."""
    statement = (
        select(Submission)
        .options(
            selectinload(Submission.judge_results),
            selectinload(Submission.problem).selectinload(Problem.test_cases),
            selectinload(Submission.contest),
        )
        .where(Submission.id == submission_id)
    )
    return db.scalar(statement)


def list_failed_submissions(
    db: Session,
    *,
    limit: int = 20,
    status: JudgeStatus | None = None,
) -> list[Submission]:
    """Return recent failed submissions for admin monitoring."""
    failure_statuses = [JudgeStatus.WA, JudgeStatus.TLE, JudgeStatus.RE, JudgeStatus.CE]
    statement = (
        select(Submission)
        .options(
            selectinload(Submission.user),
            selectinload(Submission.problem),
            selectinload(Submission.contest),
            selectinload(Submission.judge_results),
        )
        .where(Submission.status.in_(failure_statuses))
        .order_by(Submission.created_at.desc(), Submission.id.desc())
    )
    if status is not None:
        statement = statement.where(Submission.status == status)
    statement = statement.limit(limit)
    return list(db.scalars(statement))


def get_submission_status_counts(db: Session) -> dict[str, int]:
    """Return coarse submission status counters for monitoring."""
    rows = db.execute(
        select(Submission.status, func.count(Submission.id))
        .group_by(Submission.status)
    ).all()
    counts = {str(status): int(count) for status, count in rows}
    return {
        "accepted": counts.get(JudgeStatus.AC.value, 0),
        "pending": counts.get(JudgeStatus.PENDING.value, 0),
        "running": counts.get(JudgeStatus.RUNNING.value, 0),
        "failed": sum(counts.get(status.value, 0) for status in (JudgeStatus.WA, JudgeStatus.TLE, JudgeStatus.RE, JudgeStatus.CE)),
    }


def get_failure_breakdown(db: Session) -> dict[str, int]:
    """Return failure counters grouped by verdict."""
    failure_statuses = (JudgeStatus.WA, JudgeStatus.TLE, JudgeStatus.RE, JudgeStatus.CE)
    rows = db.execute(
        select(Submission.status, func.count(Submission.id))
        .where(Submission.status.in_(failure_statuses))
        .group_by(Submission.status)
    ).all()
    counts = {str(status): int(count) for status, count in rows}
    return {status.value: counts.get(status.value, 0) for status in failure_statuses}


def _build_status_trend(
    db: Session,
    *,
    statuses: tuple[JudgeStatus, ...],
    hours: int = 24,
) -> list[dict[str, int | str]]:
    """Return hourly submission counts for the given status set."""
    now = datetime.now(timezone.utc)
    window_start = now - timedelta(hours=hours - 1)
    rows = db.execute(
        select(
            func.date_trunc("hour", Submission.created_at).label("bucket"),
            func.count(Submission.id),
        )
        .where(Submission.status.in_(statuses), Submission.created_at >= window_start)
        .group_by("bucket")
        .order_by("bucket")
    ).all()
    counts_by_hour = {bucket: int(count) for bucket, count in rows if bucket is not None}

    trend: list[dict[str, int | str]] = []
    for offset in range(hours):
        bucket = (window_start + timedelta(hours=offset)).replace(minute=0, second=0, microsecond=0)
        trend.append(
            {
                "hour": bucket.isoformat(),
                "count": counts_by_hour.get(bucket, 0),
            }
        )
    return trend


def get_failure_trend(db: Session, *, hours: int = 24) -> list[dict[str, int | str]]:
    """Return hourly failed submission counts for the recent time window."""
    return _build_status_trend(
        db,
        statuses=(JudgeStatus.WA, JudgeStatus.TLE, JudgeStatus.RE, JudgeStatus.CE),
        hours=hours,
    )


def get_accepted_trend(db: Session, *, hours: int = 24) -> list[dict[str, int | str]]:
    """Return hourly AC submission counts for the recent time window."""
    return _build_status_trend(db, statuses=(JudgeStatus.AC,), hours=hours)


def get_wrong_answer_trend(db: Session, *, hours: int = 24) -> list[dict[str, int | str]]:
    """Return hourly WA submission counts for the recent time window."""
    return _build_status_trend(db, statuses=(JudgeStatus.WA,), hours=hours)


def retry_submission(db: Session, submission_id: int) -> Submission | None:
    """Reset one failed submission and enqueue it again."""
    submission = get_submission_by_id(db, submission_id)
    if submission is None:
        return None
    if submission.status in {JudgeStatus.PENDING, JudgeStatus.RUNNING}:
        raise ValueError("Submission is already pending or running")
    if submission.status == JudgeStatus.AC:
        raise ValueError("Accepted submissions do not need retry")

    db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission_id))
    submission.status = JudgeStatus.PENDING
    db.commit()
    db.refresh(submission)
    enqueue_submission(submission_id, attempt=1)
    return submission


def retry_submissions(db: Session, submission_ids: list[int]) -> tuple[list[Submission], list[str]]:
    """Retry multiple submissions and collect per-item failures."""
    queued: list[Submission] = []
    rejected: list[str] = []
    seen_ids: set[int] = set()

    for submission_id in submission_ids:
        if submission_id in seen_ids:
            continue
        seen_ids.add(submission_id)
        try:
            submission = retry_submission(db, submission_id)
            if submission is None:
                rejected.append(f"#{submission_id}: 提交不存在")
                continue
            queued.append(submission)
        except ValueError as exc:
            rejected.append(f"#{submission_id}: {exc}")

    return queued, rejected


def rejudge_submissions(
    db: Session,
    *,
    problem_id: int | None = None,
    contest_id: int | None = None,
    status: JudgeStatus | None = None,
) -> tuple[int, list[int], list[str]]:
    """Reset finished submissions in one scope and enqueue them again."""
    statement = select(Submission).order_by(Submission.id.asc())
    if problem_id is not None:
        statement = statement.where(Submission.problem_id == problem_id)
    if contest_id is not None:
        statement = statement.where(Submission.contest_id == contest_id)
    if status is not None:
        statement = statement.where(Submission.status == status)

    submissions = list(db.scalars(statement))
    matched_count = len(submissions)
    if not submissions:
        return 0, [], []

    rejected: list[str] = []
    queued_ids: list[int] = []

    for submission in submissions:
        if submission.status in {JudgeStatus.PENDING, JudgeStatus.RUNNING}:
            rejected.append(f"#{submission.id}: Submission is already pending or running")
            continue
        submission.status = JudgeStatus.PENDING
        queued_ids.append(submission.id)

    if queued_ids:
        db.execute(delete(JudgeResult).where(JudgeResult.submission_id.in_(queued_ids)))
        db.commit()
        for submission_id in queued_ids:
            enqueue_submission(submission_id, attempt=1)
    else:
        db.rollback()

    return matched_count, queued_ids, rejected


def _build_submission_statement(
    *,
    status: JudgeStatus | None = None,
    language: str | None = None,
    problem_id: int | None = None,
    contest_id: int | None = None,
    query: str | None = None,
    user_id: int | None = None,
):
    statement = (
        select(Submission)
        .join(Submission.problem)
        .join(Submission.user)
        .options(
            selectinload(Submission.user),
            selectinload(Submission.problem),
            selectinload(Submission.contest),
            selectinload(Submission.judge_results),
        )
    )

    if user_id is not None:
        statement = statement.where(Submission.user_id == user_id)
    if status is not None:
        statement = statement.where(Submission.status == status)
    if language:
        statement = statement.where(Submission.language == language)
    if problem_id is not None:
        statement = statement.where(Submission.problem_id == problem_id)
    if contest_id is not None:
        if contest_id == -1:
            statement = statement.where(Submission.contest_id.is_(None))
        else:
            statement = statement.where(Submission.contest_id == contest_id)
    if query:
        normalized = query.strip()
        if normalized:
            search_conditions = [
                Problem.title.ilike(f"%{normalized}%"),
                Problem.slug.ilike(f"%{normalized}%"),
                User.username.ilike(f"%{normalized}%"),
            ]
            if normalized.isdigit():
                search_conditions.append(Submission.id == int(normalized))
            statement = statement.where(or_(*search_conditions))

    return statement.order_by(Submission.created_at.desc(), Submission.id.desc())


def _count_submissions(db: Session, statement) -> int:
    counted = statement.order_by(None).subquery()
    return int(db.scalar(select(func.count()).select_from(counted)) or 0)


def list_submissions_for_user(
    db: Session,
    user_id: int,
    *,
    status: JudgeStatus | None = None,
    language: str | None = None,
    problem_id: int | None = None,
    contest_id: int | None = None,
    query: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Submission], int]:
    """Return paginated submissions created by a user."""
    statement = _build_submission_statement(
        user_id=user_id,
        status=status,
        language=language,
        problem_id=problem_id,
        contest_id=contest_id,
        query=query,
    )
    total = _count_submissions(db, statement)
    offset = max(page - 1, 0) * page_size
    items = list(db.scalars(statement.offset(offset).limit(page_size)))
    return items, total


def list_submissions(
    db: Session,
    *,
    status: JudgeStatus | None = None,
    language: str | None = None,
    problem_id: int | None = None,
    contest_id: int | None = None,
    query: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[Submission], int]:
    """Return paginated submissions for the global submissions table."""
    statement = _build_submission_statement(
        status=status,
        language=language,
        problem_id=problem_id,
        contest_id=contest_id,
        query=query,
    )
    total = _count_submissions(db, statement)
    offset = max(page - 1, 0) * page_size
    items = list(db.scalars(statement.offset(offset).limit(page_size)))
    return items, total
