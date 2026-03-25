"""DOMjudge integration service.

This module connects the local submission flow to a DOMjudge instance through
the official Contest API style endpoints exposed by DOMjudge.
"""

from __future__ import annotations

import base64
import io
import time
import zipfile

from sqlalchemy import delete

from app.core.config import settings
from app.core.enums import JudgeStatus, ProgrammingLanguage
from app.db.session import SessionLocal
from app.models.judge_result import JudgeResult
from app.models.problem import Problem
from app.models.submission import Submission


class DOMjudgeClient:
    """Small synchronous client for the subset of DOMjudge APIs we need."""

    def __init__(self) -> None:
        import requests
        from requests.auth import HTTPBasicAuth

        self.base_url = settings.domjudge_api_base_url
        self.requests = requests
        self.auth = HTTPBasicAuth(settings.domjudge_username, settings.domjudge_password)
        self.timeout = 30

    def submit_solution(self, problem_id: str, language_id: str, source_code: str, entry_point: str | None) -> dict:
        """Create a new submission inside DOMjudge."""
        payload = {
            "problem_id": problem_id,
            "language_id": language_id,
            "files": [{"data": self._build_zip_base64(language_id, source_code)}],
        }
        if entry_point is not None:
            payload["entry_point"] = entry_point

        response = self.requests.post(
            f"{self._contest_url()}/submissions",
            auth=self.auth,
            json=payload,
            timeout=self.timeout,
        )
        response.raise_for_status()
        return response.json()

    def get_submission_judgements(self, external_submission_id: str) -> list[dict]:
        """Fetch judgements and filter by submission id locally for compatibility."""
        response = self.requests.get(
            f"{self._contest_url()}/judgements",
            auth=self.auth,
            params={"submission_id": external_submission_id},
            timeout=self.timeout,
        )
        response.raise_for_status()
        judgements = response.json()
        return [item for item in judgements if str(item.get("submission_id")) == str(external_submission_id)]

    def get_runs_for_judgement(self, judgement_id: str) -> list[dict]:
        """Fetch runs for the provided judgement."""
        response = self.requests.get(
            f"{self._contest_url()}/runs",
            auth=self.auth,
            params={"judgement_id": judgement_id},
            timeout=self.timeout,
        )
        response.raise_for_status()
        runs = response.json()
        return [item for item in runs if str(item.get("judgement_id")) == str(judgement_id)]

    def _contest_url(self) -> str:
        """Build the contest-scoped API prefix."""
        return f"{self.base_url}/contests/{settings.domjudge_contest_id}"

    def _build_zip_base64(self, language_id: str, source_code: str) -> str:
        """Create the base64 zip payload expected by Contest API submissions."""
        filename = _submission_filename(language_id)
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(filename, source_code)
        return base64.b64encode(buffer.getvalue()).decode("utf-8")


def run_domjudge_judge(submission_id: int) -> None:
    """Submit to DOMjudge, poll judgement status and write back local results."""
    client = DOMjudgeClient()
    db = SessionLocal()
    try:
        submission = db.get(Submission, submission_id)
        if submission is None:
            return

        problem = db.get(Problem, submission.problem_id)
        if problem is None:
            _mark_submission_failed(db, submission_id, "Problem not found while dispatching to DOMjudge.")
            return

        domjudge_problem_id = problem.domjudge_problem_id or problem.slug
        language_id = _map_language_to_domjudge(submission.language)
        entry_point = _entry_point_for_language(submission.language)

        submission.status = JudgeStatus.RUNNING
        db.commit()

        created = client.submit_solution(domjudge_problem_id, language_id, submission.source_code, entry_point)
        submission.external_submission_id = str(created["id"])
        db.commit()
    except Exception as exc:
        db.rollback()
        _mark_submission_failed(db, submission_id, f"DOMjudge submit failed: {exc}")
        db.close()
        return
    finally:
        if db.is_active:
            db.close()

    _poll_domjudge_until_finished(submission_id, client)


def _poll_domjudge_until_finished(submission_id: int, client: DOMjudgeClient) -> None:
    """Poll DOMjudge judgements until a final verdict is available or timeout hits."""
    deadline = time.time() + settings.domjudge_max_poll_seconds

    while time.time() < deadline:
        db = SessionLocal()
        try:
            submission = db.get(Submission, submission_id)
            if submission is None or not submission.external_submission_id:
                return

            judgements = client.get_submission_judgements(submission.external_submission_id)
            if not judgements:
                db.close()
                time.sleep(settings.domjudge_poll_interval_seconds)
                continue

            current = judgements[-1]
            verdict = current.get("simplified_judgement_type_id") or current.get("judgement_type_id")
            if not verdict:
                submission.status = JudgeStatus.RUNNING
                db.commit()
                db.close()
                time.sleep(settings.domjudge_poll_interval_seconds)
                continue

            final_status = _map_domjudge_verdict(verdict)
            runs = client.get_runs_for_judgement(str(current["id"]))
            _persist_judge_results(db, submission, final_status, runs)
            return
        except Exception as exc:
            db.rollback()
            _mark_submission_failed(db, submission_id, f"DOMjudge polling failed: {exc}")
            return
        finally:
            if db.is_active:
                db.close()

    db = SessionLocal()
    try:
        _mark_submission_failed(db, submission_id, "DOMjudge polling timed out.")
    finally:
        db.close()


def _persist_judge_results(db, submission: Submission, final_status: JudgeStatus, runs: list[dict]) -> None:
    """Replace local per-testcase results from DOMjudge runs and finalize submission."""
    submission.status = final_status
    db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission.id))

    if runs:
        for run in sorted(runs, key=lambda item: item.get("ordinal", 0)):
            run_status = _map_domjudge_verdict(run.get("judgement_type_id"))
            db.add(
                JudgeResult(
                    submission_id=submission.id,
                    testcase_index=int(run.get("ordinal", 1)),
                    status=run_status,
                    execution_time_ms=_seconds_to_ms(run.get("run_time")),
                    memory_kb=None,
                    stdout=None,
                    stderr=None,
                )
            )
    else:
        db.add(
            JudgeResult(
                submission_id=submission.id,
                testcase_index=1,
                status=final_status,
                execution_time_ms=None,
                memory_kb=None,
                stdout=None,
                stderr="DOMjudge finished without exposing per-run data.",
            )
        )

    db.commit()


def _mark_submission_failed(db, submission_id: int, message: str) -> None:
    """Mark the local submission as a failed integration run."""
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


def _map_language_to_domjudge(language: ProgrammingLanguage) -> str:
    """Translate local language enum to DOMjudge language ID."""
    if language == ProgrammingLanguage.C11:
        return settings.domjudge_language_c11
    if language == ProgrammingLanguage.CPP20:
        return settings.domjudge_language_cpp20
    if language == ProgrammingLanguage.CSHARP:
        return settings.domjudge_language_csharp
    if language == ProgrammingLanguage.GO:
        return settings.domjudge_language_go
    if language == ProgrammingLanguage.JAVA17:
        return settings.domjudge_language_java17
    if language == ProgrammingLanguage.JAVASCRIPT:
        return settings.domjudge_language_javascript
    if language == ProgrammingLanguage.KOTLIN:
        return settings.domjudge_language_kotlin
    if language == ProgrammingLanguage.PHP:
        return settings.domjudge_language_php
    if language == ProgrammingLanguage.PYTHON311:
        return settings.domjudge_language_python311
    if language == ProgrammingLanguage.RUST:
        return settings.domjudge_language_rust
    raise ValueError(f"Unsupported language mapping: {language}")


def _entry_point_for_language(language: ProgrammingLanguage) -> str | None:
    """Provide entry point only for languages that require it."""
    if language == ProgrammingLanguage.PYTHON311:
        return "main.py"
    if language == ProgrammingLanguage.JAVA17:
        return "Main"
    if language == ProgrammingLanguage.KOTLIN:
        return "MainKt"
    return None


def _submission_filename(language_id: str) -> str:
    """Choose the filename inside the zip archive from language."""
    lowered = language_id.lower()
    if "php" in lowered:
        return "main.php"
    if "js" in lowered or "javascript" in lowered or "node" in lowered:
        return "main.js"
    if "java" in lowered:
        return "Main.java"
    if "kotlin" in lowered or lowered == "kt":
        return "Main.kt"
    if "py" in lowered or "python" in lowered:
        return "main.py"
    if "rust" in lowered or lowered == "rs":
        return "main.rs"
    if "go" in lowered:
        return "main.go"
    if "sharp" in lowered or "c#" in lowered or lowered == "cs":
        return "Program.cs"
    if lowered in {"c", "c11"} or lowered.startswith("c-"):
        return "main.c"
    return "main.cpp"


def _map_domjudge_verdict(verdict: str | None) -> JudgeStatus:
    """Map DOMjudge judgement types to local OJ verdicts."""
    normalized = (verdict or "").replace("-", "").replace("_", "").upper()
    mapping = {
        "AC": JudgeStatus.AC,
        "CORRECT": JudgeStatus.AC,
        "WA": JudgeStatus.WA,
        "WRONGANSWER": JudgeStatus.WA,
        "NOOUTPUT": JudgeStatus.WA,
        "PRESENTATIONERROR": JudgeStatus.WA,
        "TLE": JudgeStatus.TLE,
        "TIMELIMIT": JudgeStatus.TLE,
        "TIMELIMITEXCEEDED": JudgeStatus.TLE,
        "CE": JudgeStatus.CE,
        "COMPILERERROR": JudgeStatus.CE,
        "RE": JudgeStatus.RE,
        "RUNERROR": JudgeStatus.RE,
        "RUNTIMEERROR": JudgeStatus.RE,
        "MEMORYLIMIT": JudgeStatus.RE,
        "OUTPUTLIMIT": JudgeStatus.RE,
    }
    return mapping.get(normalized, JudgeStatus.RE)


def _seconds_to_ms(value: float | int | None) -> int | None:
    """Convert a floating-point seconds duration to integer milliseconds."""
    if value is None:
        return None
    return int(float(value) * 1000)
