"""Judge0-based judging backend."""

from __future__ import annotations

import base64
from dataclasses import dataclass
from functools import lru_cache
import io
import json
import re
import textwrap
import time
from uuid import uuid4
import zipfile

import requests
from sqlalchemy import delete, select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.enums import JudgeStatus, ProgrammingLanguage, SUPPORTED_SUBMISSION_LANGUAGES
from app.db.session import SessionLocal
from app.models.judge_result import JudgeResult
from app.models.submission import Submission
from app.models.test_case import TestCase
from app.services.judge_queue_service import (
    register_judge0_active_submission,
    unregister_judge0_active_submission,
)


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

JUDGE0_FALLBACK_SUPPORTED_LANGUAGES: tuple[ProgrammingLanguage, ...] = SUPPORTED_SUBMISSION_LANGUAGES

JUDGE0_MULTI_FILE_ALLOWED_LANGUAGES: tuple[ProgrammingLanguage, ...] = JUDGE0_FALLBACK_SUPPORTED_LANGUAGES

JUDGE0_INFRASTRUCTURE_ERROR_HINTS = (
    "No such file or directory @ rb_sysopen - /box/",
    "Failed to create control group",
    "Cannot write /sys/fs/cgroup/memory/",
)

JUDGE0_MULTI_FILE_LANGUAGE_PATTERN = "multi-file program"
JUDGE0_REPORT_PREFIX = "__OJ_REPORT__="
JUDGE0_OUTPUT_TRUNCATION_LIMIT = 4000
JAVA_MAIN_CLASS_PATTERN = re.compile(
    r"\b(?:public\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)\b[\s\S]*?\bpublic\s+static\s+void\s+main\s*\(",
    re.MULTILINE,
)
JAVA_PUBLIC_CLASS_PATTERN = re.compile(r"\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)\b")


@dataclass(frozen=True)
class MultiFileRuntimeSpec:
    source_filename: str
    compile_script: str | None
    run_command: list[str]


@dataclass
class MultiFileJudgeResult:
    testcase_index: int
    status: JudgeStatus
    execution_time_ms: int | None
    memory_kb: int | None
    stdout: str | None
    stderr: str | None


@dataclass
class MultiFileJudgeReport:
    final_status: JudgeStatus
    results: list[MultiFileJudgeResult]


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

        active_submission_lease = f"{submission.id}:{uuid4().hex}"
        try:
            register_judge0_active_submission(active_submission_lease)
        except Exception:
            pass

        try:
            try:
                client = Judge0Client()
                _ensure_judge0_language_is_supported(submission.language)
                multifile_language_id = client.resolve_multifile_language_id()
                submission_bundle = _build_multifile_submission_bundle(
                    language=submission.language,
                    source_code=submission.source_code,
                    test_cases=test_cases,
                    time_limit_ms=submission.problem.time_limit_ms,
                )
                result = client.run_multifile_submission(
                    multifile_language_id=multifile_language_id,
                    encoded_bundle=submission_bundle,
                    testcase_count=len(test_cases),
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

            judge_report = _parse_multifile_judge_report(result, testcase_count=len(test_cases))
            for testcase_result in judge_report.results:
                db.add(
                    JudgeResult(
                        submission_id=submission.id,
                        testcase_index=testcase_result.testcase_index,
                        status=testcase_result.status,
                        execution_time_ms=testcase_result.execution_time_ms,
                        memory_kb=testcase_result.memory_kb,
                        stdout=testcase_result.stdout,
                        stderr=testcase_result.stderr,
                    )
                )
        finally:
            try:
                unregister_judge0_active_submission(active_submission_lease)
            except Exception:
                pass

        submission.status = judge_report.final_status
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
    token: str | None = None


class Judge0Client:
    def __init__(self) -> None:
        self.base_url = settings.judge0_base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update({"Accept": "application/json"})
        if settings.judge0_api_token:
            self.session.headers.update({"X-Auth-Token": settings.judge0_api_token})

    def resolve_language_id(self, language: ProgrammingLanguage) -> int:
        languages = _fetch_judge0_languages(self.base_url, settings.judge0_api_token)
        match = _find_judge0_language_match(language, languages)
        if match is not None:
            return int(match["id"])
        raise Judge0Error(f"Judge0 does not provide a compatible runtime for language: {language.value}")

    def resolve_multifile_language_id(self) -> int:
        languages = _fetch_judge0_languages(self.base_url, settings.judge0_api_token)
        for item in languages:
            name = str(item.get("name") or "").strip().lower()
            if JUDGE0_MULTI_FILE_LANGUAGE_PATTERN in name:
                return int(item["id"])
        raise Judge0Error("Judge0 does not provide the required 'Multi-file program' runtime.")

    def run_multifile_submission(
        self,
        *,
        multifile_language_id: int,
        encoded_bundle: str,
        testcase_count: int,
        time_limit_ms: int,
        memory_limit_mb: int | None,
    ) -> Judge0RunResult:
        request_payload = {
            "language_id": multifile_language_id,
            "additional_files": encoded_bundle,
            "cpu_time_limit": _compute_multifile_cpu_limit_seconds(testcase_count, time_limit_ms),
            "wall_time_limit": _compute_multifile_wall_limit_seconds(testcase_count, time_limit_ms),
            "memory_limit": _compute_multifile_memory_limit_kb(memory_limit_mb),
        }
        try:
            response = self.session.post(
                f"{self.base_url}/submissions/?wait=true",
                json=request_payload,
                timeout=settings.judge0_wait_timeout_seconds,
            )
            response.raise_for_status()
        except requests.Timeout as exc:
            raise Judge0RetryableError(f"Judge0 timed out while waiting for multi-file submission result: {exc}") from exc
        except requests.HTTPError as exc:
            details = _format_judge0_http_error(exc.response)
            if exc.response is not None and exc.response.status_code == 422:
                raise Judge0Error(f"Judge0 rejected multi-file submission: {details}") from exc
            raise Judge0RetryableError(f"Judge0 multi-file submission request failed: {details}") from exc
        except requests.RequestException as exc:
            raise Judge0RetryableError(f"Judge0 multi-file submission request failed: {exc}") from exc

        return _parse_judge0_run_result(response.json())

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
            token=payload.get("token"),
        )

    def create_submission_batch(
        self,
        *,
        source_code: str,
        language_id: int,
        test_cases: list[TestCase],
        time_limit_ms: int,
        memory_limit_mb: int | None,
    ) -> list[str]:
        request_payload = {
            "submissions": [
                {
                    "source_code": source_code,
                    "language_id": language_id,
                    "stdin": test_case.input_data,
                    "expected_output": test_case.expected_output,
                    "cpu_time_limit": max(time_limit_ms / 1000, 0.1),
                    "wall_time_limit": max(time_limit_ms / 1000, 0.1) + 1,
                    "memory_limit": max((memory_limit_mb or 128) * 1024, 32768),
                }
                for test_case in test_cases
            ]
        }
        try:
            response = self.session.post(
                f"{self.base_url}/submissions/batch",
                json=request_payload,
                timeout=settings.judge0_wait_timeout_seconds,
            )
            response.raise_for_status()
        except requests.Timeout as exc:
            raise Judge0RetryableError(f"Judge0 timed out while creating batch submissions: {exc}") from exc
        except requests.RequestException as exc:
            raise Judge0RetryableError(f"Judge0 batch submission request failed: {exc}") from exc

        payload = response.json()
        if not isinstance(payload, list):
            raise Judge0Error("Judge0 batch submission returned an unexpected payload.")

        tokens: list[str] = []
        for index, item in enumerate(payload, start=1):
            token = str(item.get("token") or "").strip() if isinstance(item, dict) else ""
            if token:
                tokens.append(token)
                continue
            raise Judge0Error(f"Judge0 rejected testcase #{index}: {_format_batch_item_error(item)}")
        return tokens

    def wait_for_submission_batch(self, tokens: list[str]) -> dict[str, Judge0RunResult]:
        if not tokens:
            return {}

        deadline = time.monotonic() + settings.judge0_wait_timeout_seconds
        pending_tokens = set(tokens)
        resolved: dict[str, Judge0RunResult] = {}

        while pending_tokens:
            for chunk in _chunked(sorted(pending_tokens), settings.judge0_batch_tokens_per_request):
                batch_results = self.get_submission_batch(chunk)
                for token, result in batch_results.items():
                    if _is_judge0_result_pending(result):
                        continue
                    resolved[token] = result
                    pending_tokens.discard(token)

            if not pending_tokens:
                break

            if time.monotonic() >= deadline:
                raise Judge0RetryableError(
                    f"Judge0 batch polling timed out with {len(pending_tokens)} testcase(s) still pending."
                )

            time.sleep(max(settings.judge0_poll_interval_seconds, 0.05))

        return resolved

    def get_submission_batch(self, tokens: list[str]) -> dict[str, Judge0RunResult]:
        if not tokens:
            return {}
        try:
            response = self.session.get(
                f"{self.base_url}/submissions/batch",
                params={
                    "tokens": ",".join(tokens),
                    "fields": "token,stdout,stderr,compile_output,message,status,time,memory",
                },
                timeout=min(settings.judge0_wait_timeout_seconds, 30),
            )
            response.raise_for_status()
        except requests.Timeout as exc:
            raise Judge0RetryableError(f"Judge0 timed out while polling batch submissions: {exc}") from exc
        except requests.RequestException as exc:
            raise Judge0RetryableError(f"Judge0 batch polling request failed: {exc}") from exc

        payload = response.json()
        submissions = payload.get("submissions") if isinstance(payload, dict) else None
        if not isinstance(submissions, list):
            raise Judge0Error("Judge0 batch polling returned an unexpected payload.")

        results: dict[str, Judge0RunResult] = {}
        for item in submissions:
            result = _parse_judge0_run_result(item)
            if not result.token:
                raise Judge0Error("Judge0 batch polling returned a result without token.")
            results[result.token] = result
        return results


def get_supported_judge0_languages() -> list[ProgrammingLanguage]:
    """Return OJ languages currently supported by the configured Judge0 runtime."""
    try:
        languages = _fetch_judge0_languages(settings.judge0_base_url.rstrip("/"), settings.judge0_api_token)
    except Judge0Error:
        return list(JUDGE0_FALLBACK_SUPPORTED_LANGUAGES)

    multifile_available = any(
        JUDGE0_MULTI_FILE_LANGUAGE_PATTERN in str(item.get("name") or "").strip().lower()
        for item in languages
    )
    if not multifile_available:
        return []

    supported: list[ProgrammingLanguage] = []
    for language in JUDGE0_MULTI_FILE_ALLOWED_LANGUAGES:
        if _find_judge0_language_match(language, languages) is not None:
            supported.append(language)
    return supported


def _ensure_judge0_language_is_supported(language: ProgrammingLanguage) -> None:
    supported = get_supported_judge0_languages()
    if language in supported:
        return
    supported_labels = ", ".join(item.value for item in supported) if supported else "none"
    raise Judge0Error(f"Judge0 does not currently support language: {language.value}. Supported languages: {supported_labels}")


def _find_judge0_language_match(language: ProgrammingLanguage, languages: tuple[dict, ...]) -> dict | None:
    patterns = LANGUAGE_NAME_PATTERNS[language]
    for pattern in patterns:
        for item in languages:
            name = str(item.get("name") or "")
            if pattern in name.lower():
                return item
    return None


def _build_multifile_submission_bundle(
    *,
    language: ProgrammingLanguage,
    source_code: str,
    test_cases: list[TestCase],
    time_limit_ms: int,
) -> str:
    normalized_source_code = _normalize_submission_source_code(source_code)
    runtime_spec = _build_multifile_runtime_spec(language, normalized_source_code)
    tests_payload = [
        {
            "i": test_case.input_data,
            "o": test_case.expected_output,
        }
        for test_case in test_cases
    ]
    metadata = {
        "run_command": runtime_spec.run_command,
        "per_test_timeout_seconds": _compute_per_test_timeout_seconds(time_limit_ms),
        "testcase_count": len(test_cases),
    }

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, mode="w", compression=zipfile.ZIP_DEFLATED) as archive:
        _write_zip_entry(archive, runtime_spec.source_filename, normalized_source_code)
        _write_zip_entry(archive, "meta.json", json.dumps(metadata, separators=(",", ":")))
        _write_zip_entry(archive, "tests.json", json.dumps(tests_payload, ensure_ascii=False, separators=(",", ":")))
        _write_zip_entry(archive, "judge_runner.py", _build_judge_runner_script())
        _write_zip_entry(archive, "run", _build_run_script(), executable=True)
        if runtime_spec.compile_script:
            _write_zip_entry(archive, "compile", runtime_spec.compile_script, executable=True)

    return base64.b64encode(buffer.getvalue()).decode("ascii")


def _normalize_submission_source_code(source_code: str) -> str:
    """Normalize hidden text artifacts that can break Judge0 compilation."""
    normalized = source_code.replace("\r\n", "\n").replace("\r", "\n")
    if normalized.startswith("\ufeff"):
        normalized = normalized.removeprefix("\ufeff")
    return normalized


def _build_multifile_runtime_spec(language: ProgrammingLanguage, source_code: str) -> MultiFileRuntimeSpec:
    if language == ProgrammingLanguage.C11:
        return MultiFileRuntimeSpec(
            source_filename="main.c",
            compile_script=_build_compile_script("gcc -std=c11 -O2 -pipe -o program main.c"),
            run_command=["./program"],
        )
    if language == ProgrammingLanguage.CPP20:
        return MultiFileRuntimeSpec(
            source_filename="main.cpp",
            compile_script=_build_cpp20_compile_script(),
            run_command=["./program"],
        )
    if language == ProgrammingLanguage.CSHARP:
        return MultiFileRuntimeSpec(
            source_filename="Main.cs",
            compile_script=_build_compile_script("mcs -optimize+ -out:program.exe Main.cs"),
            run_command=["mono", "program.exe"],
        )
    if language == ProgrammingLanguage.GO:
        return MultiFileRuntimeSpec(
            source_filename="main.go",
            compile_script=_build_compile_script("go build -o program main.go"),
            run_command=["./program"],
        )
    if language == ProgrammingLanguage.JAVA17:
        class_name, source_filename = _detect_java_main_class(source_code)
        return MultiFileRuntimeSpec(
            source_filename=source_filename,
            compile_script=_build_compile_script(f"javac {source_filename}"),
            run_command=["java", class_name],
        )
    if language == ProgrammingLanguage.JAVASCRIPT:
        return MultiFileRuntimeSpec(
            source_filename="main.js",
            compile_script=None,
            run_command=["node", "main.js"],
        )
    if language == ProgrammingLanguage.KOTLIN:
        return MultiFileRuntimeSpec(
            source_filename="main.kt",
            compile_script=_build_compile_script("kotlinc main.kt -include-runtime -d program.jar"),
            run_command=["java", "-jar", "program.jar"],
        )
    if language == ProgrammingLanguage.PHP:
        return MultiFileRuntimeSpec(
            source_filename="main.php",
            compile_script=None,
            run_command=["php", "main.php"],
        )
    if language == ProgrammingLanguage.PYTHON311:
        return MultiFileRuntimeSpec(
            source_filename="main.py",
            compile_script=None,
            run_command=["python3", "main.py"],
        )
    if language == ProgrammingLanguage.RUST:
        return MultiFileRuntimeSpec(
            source_filename="main.rs",
            compile_script=_build_compile_script("rustc -O -o program main.rs"),
            run_command=["./program"],
        )
    raise Judge0Error(f"Unsupported Judge0 multi-file runtime for language: {language.value}")


def _build_compile_script(command: str) -> str:
    return f"#!/usr/bin/env bash\nset -euo pipefail\n{command}\n"


def _build_cpp20_compile_script() -> str:
    return textwrap.dedent(
        """\
        #!/usr/bin/env bash
        set -euo pipefail
        if g++ -std=c++20 -O2 -pipe -o program main.cpp 2>compile.stderr; then
          rm -f compile.stderr
          exit 0
        fi
        if g++ -std=gnu++20 -O2 -pipe -o program main.cpp 2>compile.stderr; then
          rm -f compile.stderr
          exit 0
        fi
        if g++ -std=c++2a -O2 -pipe -o program main.cpp 2>compile.stderr; then
          rm -f compile.stderr
          exit 0
        fi
        cat compile.stderr >&2
        exit 1
        """
    )


def _build_run_script() -> str:
    return "#!/usr/bin/env bash\nset -euo pipefail\nexec python3 judge_runner.py\n"


def _build_judge_runner_script() -> str:
    return textwrap.dedent(
        f"""\
        #!/usr/bin/env python3
        import json
        import os
        from pathlib import Path
        import signal
        import subprocess
        import sys
        import time

        REPORT_PREFIX = {JUDGE0_REPORT_PREFIX!r}
        OUTPUT_TRUNCATION_LIMIT = {JUDGE0_OUTPUT_TRUNCATION_LIMIT}
        TIME_BINARY = "/usr/bin/time"


        def _decode_output(data):
            if not data:
                return None
            text = data.decode("utf-8", errors="replace")
            if len(text) > OUTPUT_TRUNCATION_LIMIT:
                return text[:OUTPUT_TRUNCATION_LIMIT] + "\\n...[truncated]"
            return text


        def _normalize_output_text(value):
            normalized = value.replace("\\r\\n", "\\n").replace("\\r", "\\n")
            lines = [line.rstrip() for line in normalized.split("\\n")]
            while lines and lines[-1] == "":
                lines.pop()
            return "\\n".join(lines)


        def _kill_process_group(process):
            if process.poll() is not None:
                return
            try:
                os.killpg(process.pid, signal.SIGKILL)
            except ProcessLookupError:
                return


        def _read_memory_kb(path):
            try:
                raw_text = Path(path).read_text(encoding="utf-8", errors="replace").strip()
            except OSError:
                return None
            if not raw_text:
                return None
            first_line = raw_text.splitlines()[0].strip()
            try:
                value = int(first_line)
            except ValueError:
                return None
            return value if value >= 0 else None


        def _run_test_case(command, testcase_index, input_data, expected_output, timeout_seconds):
            start = time.monotonic()
            memory_report_path = f".judge_memory_{{testcase_index}}.txt"
            wrapped_command = list(command)
            if Path(TIME_BINARY).exists():
                wrapped_command = [TIME_BINARY, "-f", "%M", "-o", memory_report_path, *wrapped_command]
            process = subprocess.Popen(
                wrapped_command,
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                start_new_session=True,
            )
            try:
                stdout, stderr = process.communicate(
                    input=input_data.encode("utf-8"),
                    timeout=timeout_seconds,
                )
            except subprocess.TimeoutExpired:
                _kill_process_group(process)
                stdout, stderr = process.communicate()
                return {{
                    "testcase_index": testcase_index,
                    "status": "TLE",
                    "execution_time_ms": int(round((time.monotonic() - start) * 1000)),
                    "memory_kb": _read_memory_kb(memory_report_path),
                    "stdout": None,
                    "stderr": "Time limit exceeded inside Judge0 multi-file runner.",
                }}

            actual_output_text = stdout.decode("utf-8", errors="replace")
            memory_kb = _read_memory_kb(memory_report_path)
            status = "AC"
            stderr_text = _decode_output(stderr)
            stdout_text = None
            if process.returncode != 0:
                status = "RE"
                stdout_text = _decode_output(stdout)
            elif _normalize_output_text(actual_output_text) != _normalize_output_text(expected_output):
                status = "WA"
                stdout_text = actual_output_text
                if stderr_text is None:
                    stderr_text = "Output mismatch."

            return {{
                "testcase_index": testcase_index,
                "status": status,
                "execution_time_ms": int(round((time.monotonic() - start) * 1000)),
                "memory_kb": memory_kb,
                "stdout": stdout_text,
                "stderr": stderr_text,
            }}


        def _load_tests():
            payload = json.loads(Path("tests.json").read_text(encoding="utf-8"))
            if not isinstance(payload, list):
                raise ValueError("tests.json must contain a list.")
            tests = []
            for index, item in enumerate(payload, start=1):
                if not isinstance(item, dict):
                    raise ValueError("Each testcase entry must be an object.")
                tests.append((index, str(item.get("i") or ""), str(item.get("o") or "")))
            return tests


        def _emit_report(report):
            print(REPORT_PREFIX + json.dumps(report, ensure_ascii=False, separators=(",", ":")))


        def main():
            metadata = json.loads(Path("meta.json").read_text(encoding="utf-8"))
            command = metadata["run_command"]
            timeout_seconds = float(metadata["per_test_timeout_seconds"])
            tests = _load_tests()
            testcase_count = int(metadata.get("testcase_count", len(tests)))
            if testcase_count != len(tests):
                raise ValueError("meta.json testcase_count does not match tests.json.")
            results = []
            final_status = "AC"
            for testcase_index, input_data, expected_output in tests:
                testcase_result = _run_test_case(command, testcase_index, input_data, expected_output, timeout_seconds)
                results.append(testcase_result)
                if testcase_result["status"] != "AC":
                    final_status = testcase_result["status"]
                    break
            _emit_report({{"final_status": final_status, "results": results}})


        if __name__ == "__main__":
            try:
                main()
            except Exception as exc:
                _emit_report({{
                    "final_status": "RE",
                    "results": [{{
                        "testcase_index": 1,
                        "status": "RE",
                        "execution_time_ms": None,
                        "memory_kb": None,
                        "stdout": None,
                        "stderr": f"Judge runner crashed: {{exc}}",
                    }}],
                }})
                sys.exit(0)
        """
    )


def _write_zip_entry(archive: zipfile.ZipFile, path: str, content: str, *, executable: bool = False) -> None:
    info = zipfile.ZipInfo(path)
    info.compress_type = zipfile.ZIP_DEFLATED
    info.external_attr = ((0o755 if executable else 0o644) & 0xFFFF) << 16
    archive.writestr(info, content.encode("utf-8"))


def _detect_java_main_class(source_code: str) -> tuple[str, str]:
    public_match = JAVA_PUBLIC_CLASS_PATTERN.search(source_code)
    main_match = JAVA_MAIN_CLASS_PATTERN.search(source_code)
    class_name = main_match.group(1) if main_match else (public_match.group(1) if public_match else "Main")
    source_filename = f"{public_match.group(1)}.java" if public_match else "Main.java"
    return class_name, source_filename


def _compute_per_test_timeout_seconds(time_limit_ms: int) -> float:
    return max(time_limit_ms / 1000, 0.1) + 0.2


def _compute_multifile_cpu_limit_seconds(testcase_count: int, time_limit_ms: int) -> float:
    computed = max((testcase_count * max(time_limit_ms, 100)) / 1000 + 2, 2)
    return min(computed, settings.judge0_multifile_max_cpu_time_seconds)


def _compute_multifile_wall_limit_seconds(testcase_count: int, time_limit_ms: int) -> float:
    computed = _compute_multifile_cpu_limit_seconds(testcase_count, time_limit_ms) + max(3, testcase_count * 0.25)
    return min(computed, settings.judge0_multifile_max_wall_time_seconds)


def _compute_multifile_memory_limit_kb(memory_limit_mb: int | None) -> int:
    return max(((memory_limit_mb or 128) + 128) * 1024, 262144)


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


def _parse_multifile_judge_report(result: Judge0RunResult, *, testcase_count: int) -> MultiFileJudgeReport:
    top_level_status = map_judge0_status(result)
    fallback_memory_kb = result.memory_kb if (result.memory_kb is not None and result.memory_kb > 0) else None
    if top_level_status in {JudgeStatus.CE, JudgeStatus.TLE, JudgeStatus.RE}:
        return MultiFileJudgeReport(
            final_status=top_level_status,
            results=[
                MultiFileJudgeResult(
                    testcase_index=1,
                    status=top_level_status,
                    execution_time_ms=result.execution_time_ms,
                    memory_kb=fallback_memory_kb,
                    stdout=result.stdout,
                    stderr=result.stderr or result.message or result.compile_output,
                )
            ],
        )

    if not result.stdout:
        return MultiFileJudgeReport(
            final_status=JudgeStatus.RE,
            results=[
                MultiFileJudgeResult(
                    testcase_index=1,
                    status=JudgeStatus.RE,
                    execution_time_ms=result.execution_time_ms,
                    memory_kb=fallback_memory_kb,
                    stdout=None,
                    stderr="Judge0 multi-file runner did not produce a report.",
                )
            ],
        )

    report_payload = _extract_multifile_report_payload(result.stdout)
    if report_payload is None:
        return MultiFileJudgeReport(
            final_status=JudgeStatus.RE,
            results=[
                MultiFileJudgeResult(
                    testcase_index=1,
                    status=JudgeStatus.RE,
                    execution_time_ms=result.execution_time_ms,
                    memory_kb=fallback_memory_kb,
                    stdout=None,
                    stderr="Judge0 multi-file runner produced an unreadable report.",
                )
            ],
        )

    raw_results = report_payload.get("results")
    if not isinstance(raw_results, list) or not raw_results:
        return MultiFileJudgeReport(
            final_status=JudgeStatus.RE,
            results=[
                MultiFileJudgeResult(
                    testcase_index=1,
                    status=JudgeStatus.RE,
                    execution_time_ms=result.execution_time_ms,
                    memory_kb=fallback_memory_kb,
                    stdout=None,
                    stderr="Judge0 multi-file runner returned an empty testcase result list.",
                )
            ],
        )

    parsed_results: list[MultiFileJudgeResult] = []
    final_status = JudgeStatus.AC
    for item in raw_results:
        testcase_status = _coerce_judge_status(item.get("status"))
        testcase_index = _to_int_or_none(item.get("testcase_index")) or (len(parsed_results) + 1)
        parsed_results.append(
            MultiFileJudgeResult(
                testcase_index=testcase_index,
                status=testcase_status,
                execution_time_ms=_to_int_or_none(item.get("execution_time_ms")),
                memory_kb=_coerce_memory_kb(item.get("memory_kb"), fallback_memory_kb),
                stdout=item.get("stdout"),
                stderr=item.get("stderr"),
            )
        )
        if testcase_status != JudgeStatus.AC and final_status == JudgeStatus.AC:
            final_status = testcase_status

    declared_final_status = _coerce_judge_status(report_payload.get("final_status"), default=final_status)
    if declared_final_status != final_status:
        final_status = declared_final_status

    if final_status == JudgeStatus.AC and len(parsed_results) != testcase_count:
        return MultiFileJudgeReport(
            final_status=JudgeStatus.RE,
            results=[
                MultiFileJudgeResult(
                    testcase_index=1,
                    status=JudgeStatus.RE,
                    execution_time_ms=result.execution_time_ms,
                    memory_kb=fallback_memory_kb,
                    stdout=None,
                    stderr="Judge0 multi-file runner reported AC without covering every testcase.",
                )
            ],
        )

    return MultiFileJudgeReport(final_status=final_status, results=parsed_results)


def _extract_multifile_report_payload(stdout: str) -> dict | None:
    for line in reversed(stdout.splitlines()):
        if not line.startswith(JUDGE0_REPORT_PREFIX):
            continue
        try:
            payload = json.loads(line[len(JUDGE0_REPORT_PREFIX) :])
        except json.JSONDecodeError:
            return None
        return payload if isinstance(payload, dict) else None
    return None


def _coerce_memory_kb(value, fallback: int | None = None) -> int | None:
    parsed = _to_int_or_none(value)
    if parsed is not None and parsed > 0:
        return parsed
    return fallback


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


def _parse_judge0_run_result(payload: dict) -> Judge0RunResult:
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
        token=payload.get("token"),
    )


def _is_judge0_result_pending(result: Judge0RunResult) -> bool:
    if result.status_id in {1, 2}:
        return True
    return result.status_description.strip().lower() in {"in queue", "processing"}


def _format_batch_item_error(item) -> str:
    if isinstance(item, dict):
        parts: list[str] = []
        for key, value in item.items():
            if isinstance(value, list):
                parts.append(f"{key}: {', '.join(str(entry) for entry in value)}")
            else:
                parts.append(f"{key}: {value}")
        return "; ".join(parts) if parts else "unknown error"
    return str(item)


def _format_judge0_http_error(response: requests.Response | None) -> str:
    if response is None:
        return "no response body"

    body = ""
    try:
        payload = response.json()
    except ValueError:
        body = response.text.strip()
    else:
        if isinstance(payload, dict):
            body = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
        else:
            body = str(payload)

    body = body.strip()
    if len(body) > 600:
        body = body[:600] + "...[truncated]"
    if not body:
        body = response.reason or "empty response body"
    return f"HTTP {response.status_code}: {body}"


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


def _coerce_judge_status(value, *, default: JudgeStatus = JudgeStatus.RE) -> JudgeStatus:
    if isinstance(value, JudgeStatus):
        return value
    if isinstance(value, str):
        normalized = value.strip().upper()
        for status in JudgeStatus:
            if status.value == normalized:
                return status
    return default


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
