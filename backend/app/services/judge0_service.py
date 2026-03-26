"""Judge0-based judging backend."""

from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache

import requests
from sqlalchemy import delete, select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.enums import JudgeStatus, ProgrammingLanguage
from app.db.session import SessionLocal
from app.models.judge_result import JudgeResult
from app.models.submission import Submission
from app.models.test_case import TestCase


@dataclass
class JudgeExecutionOutcome:
    finalized: bool
    retryable: bool
    message: str | None = None


LANGUAGE_NAME_PATTERNS: dict[ProgrammingLanguage, list[str]] = {
    ProgrammingLanguage.C11: ["c (gcc", "c (clang", "c "],
    ProgrammingLanguage.CPP20: ["c++", "cpp"],
    ProgrammingLanguage.CSHARP: ["c#"],
    ProgrammingLanguage.GO: ["go"],
    ProgrammingLanguage.JAVA17: ["java"],
    ProgrammingLanguage.JAVASCRIPT: ["javascript", "node.js"],
    ProgrammingLanguage.KOTLIN: ["kotlin"],
    ProgrammingLanguage.PHP: ["php"],
    ProgrammingLanguage.PYTHON311: ["python", "py"],
    ProgrammingLanguage.RUST: ["rust"],
}

JUDGE0_INFRASTRUCTURE_ERROR_HINTS = (
    "No such file or directory @ rb_sysopen - /box/",
    "Failed to create control group",
    "Cannot write /sys/fs/cgroup/memory/",
)


def judge_submission_with_judge0(submission_id: int) -> JudgeExecutionOutcome:
    db = SessionLocal()
    try:
        submission = db.scalar(
            select(Submission).options(selectinload(Submission.problem)).where(Submission.id == submission_id)
        )
        if submission is None:
            return JudgeExecutionOutcome(finalized=True, retryable=False)

        test_cases = list(
            db.scalars(
                select(TestCase).where(TestCase.problem_id == submission.problem_id).order_by(TestCase.id.asc())
            )
        )
        if not test_cases:
            _mark_submission_failure(db, submission, "No test cases found for this problem.")
            return JudgeExecutionOutcome(finalized=True, retryable=False)

        submission.status = JudgeStatus.RUNNING
        db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission_id))
        db.commit()

        try:
            client = Judge0Client()
            language_id = client.resolve_language_id(submission.language)
        except Judge0RetryableError as exc:
            db.rollback()
            return JudgeExecutionOutcome(finalized=False, retryable=True, message=str(exc))
        except Judge0Error as exc:
            _mark_submission_failure(db, submission, str(exc))
            return JudgeExecutionOutcome(finalized=True, retryable=False)

        final_status = JudgeStatus.AC
        for index, test_case in enumerate(test_cases, start=1):
            try:
                result = client.run_submission(
                    source_code=submission.source_code,
                    language_id=language_id,
                    stdin=test_case.input_data,
                    expected_output=test_case.expected_output,
                    time_limit_ms=submission.problem.time_limit_ms,
                    memory_limit_mb=submission.problem.memory_limit_mb,
                )
            except Judge0RetryableError as exc:
                db.rollback()
                return JudgeExecutionOutcome(finalized=False, retryable=True, message=str(exc))
            except Judge0Error as exc:
                _mark_submission_failure(db, submission, str(exc))
                return JudgeExecutionOutcome(finalized=True, retryable=False)

            infrastructure_failure = _get_judge0_infrastructure_failure_message(result)
            if infrastructure_failure:
                _mark_submission_failure(db, submission, infrastructure_failure)
                return JudgeExecutionOutcome(finalized=True, retryable=False)

            testcase_status = map_judge0_status(result)
            db.add(
                JudgeResult(
                    submission_id=submission.id,
                    testcase_index=index,
                    status=testcase_status,
                    execution_time_ms=result.execution_time_ms,
                    memory_kb=result.memory_kb,
                    stdout=result.stdout,
                    stderr=result.stderr,
                )
            )
            if testcase_status != JudgeStatus.AC and final_status == JudgeStatus.AC:
                final_status = testcase_status
                if testcase_status in {JudgeStatus.CE, JudgeStatus.RE, JudgeStatus.TLE, JudgeStatus.WA}:
                    break

        submission.status = final_status
        db.commit()
        return JudgeExecutionOutcome(finalized=True, retryable=False)
    except Exception as exc:
        db.rollback()
        return JudgeExecutionOutcome(finalized=False, retryable=True, message=f"Judge0 worker failed: {exc}")
    finally:
        db.close()


class Judge0Error(RuntimeError):
    pass


class Judge0RetryableError(Judge0Error):
    pass


@dataclass
class Judge0RunResult:
    status_id: int | None
    status_description: str
    stdout: str | None
    stderr: str | None
    compile_output: str | None
    message: str | None
    execution_time_ms: int | None
    memory_kb: int | None


class Judge0Client:
    def __init__(self) -> None:
        self.base_url = settings.judge0_base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update({"Accept": "application/json"})
        if settings.judge0_api_token:
            self.session.headers.update({"X-Auth-Token": settings.judge0_api_token})

    def resolve_language_id(self, language: ProgrammingLanguage) -> int:
        languages = _fetch_judge0_languages(self.base_url, settings.judge0_api_token)
        patterns = LANGUAGE_NAME_PATTERNS[language]
        for pattern in patterns:
            for item in languages:
                name = str(item.get("name") or "")
                if pattern in name.lower():
                    return int(item["id"])
        raise Judge0Error(f"Judge0 does not provide a compatible runtime for language: {language.value}")

    def run_submission(
        self,
        *,
        source_code: str,
        language_id: int,
        stdin: str,
        expected_output: str,
        time_limit_ms: int,
        memory_limit_mb: int | None,
    ) -> Judge0RunResult:
        request_payload = {
            "source_code": source_code,
            "language_id": language_id,
            "stdin": stdin,
            "expected_output": expected_output,
            "cpu_time_limit": max(time_limit_ms / 1000, 0.1),
            "wall_time_limit": max(time_limit_ms / 1000, 0.1) + 1,
            "memory_limit": max((memory_limit_mb or 128) * 1024, 32768),
        }
        try:
            response = self.session.post(
                f"{self.base_url}/submissions/?wait=true",
                json=request_payload,
                timeout=settings.judge0_wait_timeout_seconds,
            )
            response.raise_for_status()
        except requests.Timeout as exc:
            raise Judge0RetryableError(f"Judge0 timed out while waiting for submission result: {exc}") from exc
        except requests.RequestException as exc:
            raise Judge0RetryableError(f"Judge0 submission request failed: {exc}") from exc

        payload = response.json()
        status = payload.get("status") or {}
        execution_time_ms = _to_execution_time_ms(payload.get("time"))
        stderr_parts = [payload.get("stderr"), payload.get("compile_output"), payload.get("message")]
        stderr = "\n".join(part for part in stderr_parts if part)
        return Judge0RunResult(
            status_id=_to_int_or_none(status.get("id")),
            status_description=str(status.get("description") or ""),
            stdout=payload.get("stdout"),
            stderr=stderr or None,
            compile_output=payload.get("compile_output"),
            message=payload.get("message"),
            execution_time_ms=execution_time_ms,
            memory_kb=_to_int_or_none(payload.get("memory")),
        )


def map_judge0_status(result: Judge0RunResult) -> JudgeStatus:
    description = result.status_description.strip().lower()
    if result.compile_output:
        return JudgeStatus.CE
    if "accepted" in description:
        return JudgeStatus.AC
    if "wrong answer" in description:
        return JudgeStatus.WA
    if "time limit" in description:
        return JudgeStatus.TLE
    if "compilation" in description:
        return JudgeStatus.CE
    if any(item in description for item in ("runtime error", "internal error", "exec format error", "memory limit", "output limit")):
        return JudgeStatus.RE
    if description in {"in queue", "processing"}:
        return JudgeStatus.PENDING
    return JudgeStatus.RE


def _get_judge0_infrastructure_failure_message(result: Judge0RunResult) -> str | None:
    parts = [
        result.status_description,
        result.stdout,
        result.stderr,
        result.compile_output,
        result.message,
    ]
    flattened = "\n".join(part for part in parts if part)
    if any(hint in flattened for hint in JUDGE0_INFRASTRUCTURE_ERROR_HINTS):
        return (
            "Judge0 sandbox initialization failed. "
            "This host appears incompatible with Judge0's isolate/cgroup setup "
            "(for example, a cgroup v2-only kernel without legacy memory cgroups)."
        )
    return None


def _mark_submission_failure(db, submission: Submission, message: str) -> None:
    submission.status = JudgeStatus.RE
    db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission.id))
    db.add(
        JudgeResult(
            submission_id=submission.id,
            testcase_index=1,
            status=JudgeStatus.RE,
            execution_time_ms=None,
            memory_kb=None,
            stdout=None,
            stderr=message,
        )
    )
    db.commit()


def _to_execution_time_ms(value) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(round(float(value) * 1000))
    except (TypeError, ValueError):
        return None


def _to_int_or_none(value) -> int | None:
    if value in (None, ""):
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


@lru_cache(maxsize=8)
def _fetch_judge0_languages(base_url: str, api_token: str) -> tuple[dict, ...]:
    session = requests.Session()
    session.headers.update({"Accept": "application/json"})
    if api_token:
        session.headers.update({"X-Auth-Token": api_token})
    try:
        response = session.get(f"{base_url}/languages", timeout=30)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise Judge0RetryableError(f"Judge0 languages request failed: {exc}") from exc
    payload = response.json()
    return tuple(payload if isinstance(payload, list) else [])
