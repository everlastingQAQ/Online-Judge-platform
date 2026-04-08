from __future__ import annotations

import base64
import io
import json
import zipfile

from app.core.enums import JudgeStatus, ProgrammingLanguage
from app.models import JudgeResult, Submission
from app.services import judge0_service
from app.services.judge0_service import Judge0Client, Judge0RunResult
from tests.helpers import create_problem, create_submission, create_test_case


class _FakeResponse:
    def __init__(self, payload):
        self._payload = payload

    def raise_for_status(self):
        return None

    def json(self):
        return self._payload


def test_map_judge0_status_maps_common_verdicts() -> None:
    assert judge0_service.map_judge0_status(
        Judge0RunResult(3, "Accepted", "ok", None, None, None, 12, 1024)
    ) == JudgeStatus.AC
    assert judge0_service.map_judge0_status(
        Judge0RunResult(5, "Time Limit Exceeded", "", None, None, None, 12, 1024)
    ) == JudgeStatus.TLE
    assert judge0_service.map_judge0_status(
        Judge0RunResult(6, "Compilation Error", "", "", "compile error", None, None, None)
    ) == JudgeStatus.CE
    assert judge0_service.map_judge0_status(
        Judge0RunResult(7, "Runtime Error (NZEC)", "", "boom", None, None, 12, 1024)
    ) == JudgeStatus.RE


def test_judge0_client_resolves_multifile_language_id(monkeypatch) -> None:
    client = Judge0Client()
    monkeypatch.setattr(
        judge0_service,
        "_fetch_judge0_languages",
        lambda base_url, token: (
            {"id": 54, "name": "C++ (GCC 9.2.0)"},
            {"id": 89, "name": "Multi-file program"},
        ),
    )

    assert client.resolve_multifile_language_id() == 89


def test_get_supported_judge0_languages_intersects_multifile_and_runtime_languages(monkeypatch) -> None:
    monkeypatch.setattr(
        judge0_service,
        "_fetch_judge0_languages",
        lambda base_url, token: (
            {"id": 50, "name": "C (GCC 9.2.0)"},
            {"id": 54, "name": "C++ (GCC 9.2.0)"},
            {"id": 62, "name": "Java (OpenJDK 13.0.1)"},
            {"id": 71, "name": "Python (3.8.1)"},
            {"id": 89, "name": "Multi-file program"},
        ),
    )

    supported = judge0_service.get_supported_judge0_languages()

    assert supported == [
        ProgrammingLanguage.C11,
        ProgrammingLanguage.CPP20,
        ProgrammingLanguage.JAVA17,
        ProgrammingLanguage.PYTHON311,
    ]


def test_get_supported_judge0_languages_falls_back_when_language_probe_fails(monkeypatch) -> None:
    def _raise(*args, **kwargs):
        raise judge0_service.Judge0Error("boom")

    monkeypatch.setattr(judge0_service, "_fetch_judge0_languages", _raise)

    supported = judge0_service.get_supported_judge0_languages()

    assert supported == list(judge0_service.JUDGE0_FALLBACK_SUPPORTED_LANGUAGES)


def test_build_multifile_submission_bundle_contains_scripts_and_tests() -> None:
    test_cases = [
        type("Case", (), {"input_data": "1 2\n", "expected_output": "3\n"})(),
        type("Case", (), {"input_data": "5 7\n", "expected_output": "12\n"})(),
    ]

    encoded_bundle = judge0_service._build_multifile_submission_bundle(
        language=ProgrammingLanguage.CPP20,
        source_code="#include <bits/stdc++.h>\nint main(){return 0;}\n",
        test_cases=test_cases,
        time_limit_ms=1000,
    )

    archive_bytes = base64.b64decode(encoded_bundle.encode("ascii"))
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        names = set(archive.namelist())
        assert {"compile", "run", "judge_runner.py", "meta.json", "tests.json", "main.cpp"} <= names

        metadata = json.loads(archive.read("meta.json").decode("utf-8"))
        assert metadata["run_command"] == ["./program"]
        assert metadata["testcase_count"] == 2

        tests_payload = json.loads(archive.read("tests.json").decode("utf-8"))
        assert tests_payload == [{"i": "1 2\n", "o": "3\n"}, {"i": "5 7\n", "o": "12\n"}]

        compile_script = archive.read("compile").decode("utf-8")
        assert "g++ -std=c++20 -O2 -pipe -o program main.cpp" in compile_script


def test_build_multifile_submission_bundle_normalizes_bom_and_crlf_for_cpp_comments() -> None:
    encoded_bundle = judge0_service._build_multifile_submission_bundle(
        language=ProgrammingLanguage.CPP20,
        source_code="\ufeff// 注释\r\n#include <bits/stdc++.h>\r\nint main(){return 0;}\r\n",
        test_cases=[],
        time_limit_ms=1000,
    )

    archive_bytes = base64.b64decode(encoded_bundle.encode("ascii"))
    with zipfile.ZipFile(io.BytesIO(archive_bytes)) as archive:
        source = archive.read("main.cpp").decode("utf-8")
        assert source == "// 注释\n#include <bits/stdc++.h>\nint main(){return 0;}\n"


def test_parse_multifile_judge_report_reads_embedded_report() -> None:
    report = {
        "final_status": "WA",
        "results": [
            {
                "testcase_index": 1,
                "status": "AC",
                "execution_time_ms": 8,
                "memory_kb": None,
                "stdout": None,
                "stderr": None,
            },
            {
                "testcase_index": 2,
                "status": "WA",
                "execution_time_ms": 11,
                "memory_kb": None,
                "stdout": "4\n",
                "stderr": "Output mismatch.",
            },
        ],
    }
    result = Judge0RunResult(
        status_id=3,
        status_description="Accepted",
        stdout=judge0_service.JUDGE0_REPORT_PREFIX + json.dumps(report, ensure_ascii=False),
        stderr=None,
        compile_output=None,
        message=None,
        execution_time_ms=23,
        memory_kb=1024,
    )

    parsed = judge0_service._parse_multifile_judge_report(result, testcase_count=2)

    assert parsed.final_status == JudgeStatus.WA
    assert [item.status for item in parsed.results] == [JudgeStatus.AC, JudgeStatus.WA]
    assert parsed.results[1].stdout == "4\n"


def test_build_judge_runner_script_normalizes_trailing_spaces_and_newlines() -> None:
    script = judge0_service._build_judge_runner_script()

    assert "def _normalize_output_text(value):" in script
    assert "line.rstrip()" in script
    assert 'TIME_BINARY = "/usr/bin/time"' in script
    assert '"memory_kb": memory_kb' in script


def test_judge_submission_with_judge0_records_multifile_results(db_session, sample_user, monkeypatch) -> None:
    problem = create_problem(db_session, problem_id=11, title="Multi-file Judge", slug="multifile-judge")
    create_test_case(db_session, testcase_id=11, problem_id=problem.id, input_data="1\n", expected_output="1\n")
    create_test_case(db_session, testcase_id=12, problem_id=problem.id, input_data="2\n", expected_output="2\n")
    submission = create_submission(
        db_session,
        submission_id=11,
        user_id=sample_user.id,
        problem_id=problem.id,
        status=JudgeStatus.PENDING,
    )
    submission_id = submission.id

    monkeypatch.setattr(judge0_service, "SessionLocal", lambda: db_session)
    monkeypatch.setattr(judge0_service, "register_judge0_active_submission", lambda lease_id: 1)
    monkeypatch.setattr(judge0_service, "unregister_judge0_active_submission", lambda lease_id: 0)
    monkeypatch.setattr(judge0_service, "_build_multifile_submission_bundle", lambda **kwargs: "encoded-bundle")

    class _FakeJudge0Client:
        def resolve_multifile_language_id(self):
            return 89

        def run_multifile_submission(self, **kwargs):
            assert kwargs["multifile_language_id"] == 89
            assert kwargs["encoded_bundle"] == "encoded-bundle"
            report = {
                "final_status": "WA",
                "results": [
                    {
                        "testcase_index": 1,
                        "status": "AC",
                        "execution_time_ms": 5,
                        "memory_kb": None,
                        "stdout": None,
                        "stderr": None,
                    },
                    {
                        "testcase_index": 2,
                        "status": "WA",
                        "execution_time_ms": 7,
                        "memory_kb": None,
                        "stdout": "3\n",
                        "stderr": "Output mismatch.",
                    },
                ],
            }
            return Judge0RunResult(
                status_id=3,
                status_description="Accepted",
                stdout=judge0_service.JUDGE0_REPORT_PREFIX + json.dumps(report, ensure_ascii=False),
                stderr=None,
                compile_output=None,
                message=None,
                execution_time_ms=18,
                memory_kb=2048,
            )

    next_judge_result_id = 1
    original_add = db_session.add

    def add_with_ids(instance):
        nonlocal next_judge_result_id
        if isinstance(instance, JudgeResult) and getattr(instance, "id", None) is None:
            instance.id = next_judge_result_id
            next_judge_result_id += 1
        original_add(instance)

    monkeypatch.setattr(db_session, "add", add_with_ids)
    monkeypatch.setattr(judge0_service, "Judge0Client", lambda: _FakeJudge0Client())

    outcome = judge0_service.judge_submission_with_judge0(submission.id)

    assert outcome.finalized is True
    assert outcome.retryable is False

    db_session.expire_all()
    refreshed = db_session.get(Submission, submission_id)
    assert refreshed is not None
    assert refreshed.status == JudgeStatus.WA
    assert [item.status for item in refreshed.judge_results] == [JudgeStatus.AC, JudgeStatus.WA]


def test_parse_multifile_judge_report_falls_back_to_ce() -> None:
    result = Judge0RunResult(
        status_id=6,
        status_description="Compilation Error",
        stdout=None,
        stderr=None,
        compile_output="compile failed",
        message=None,
        execution_time_ms=None,
        memory_kb=None,
    )

    parsed = judge0_service._parse_multifile_judge_report(result, testcase_count=3)

    assert parsed.final_status == JudgeStatus.CE
    assert len(parsed.results) == 1
    assert parsed.results[0].stderr == "compile failed"
