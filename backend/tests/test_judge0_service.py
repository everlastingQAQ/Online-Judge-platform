from __future__ import annotations

from app.core.enums import JudgeStatus, ProgrammingLanguage
from app.services import judge0_service
from app.services.judge0_service import Judge0Client, Judge0RunResult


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
        Judge0RunResult(4, "Wrong Answer", "", None, None, None, 12, 1024)
    ) == JudgeStatus.WA
    assert judge0_service.map_judge0_status(
        Judge0RunResult(5, "Time Limit Exceeded", "", None, None, None, 12, 1024)
    ) == JudgeStatus.TLE
    assert judge0_service.map_judge0_status(
        Judge0RunResult(6, "Compilation Error", "", "", "compile error", None, None, None)
    ) == JudgeStatus.CE
    assert judge0_service.map_judge0_status(
        Judge0RunResult(7, "Runtime Error (NZEC)", "", "boom", None, None, 12, 1024)
    ) == JudgeStatus.RE


def test_judge0_client_resolves_language_id_from_runtime_languages(monkeypatch) -> None:
    client = Judge0Client()
    monkeypatch.setattr(
        judge0_service,
        "_fetch_judge0_languages",
        lambda base_url, token: (
            {"id": 71, "name": "Python (3.11.2)"},
            {"id": 54, "name": "C++ (GCC 9.2.0)"},
        ),
    )

    assert client.resolve_language_id(ProgrammingLanguage.PYTHON311) == 71
    assert client.resolve_language_id(ProgrammingLanguage.CPP20) == 54


def test_judge0_client_run_submission_parses_result_payload(monkeypatch) -> None:
    client = Judge0Client()

    def fake_post(url, json, timeout):
        assert url.endswith("/submissions/?wait=true")
        assert json["stdin"] == "1 2\n"
        return _FakeResponse(
            {
                "stdout": "3\n",
                "stderr": None,
                "compile_output": None,
                "message": None,
                "time": "0.021",
                "memory": 2048,
                "status": {"id": 3, "description": "Accepted"},
            }
        )

    monkeypatch.setattr(client.session, "post", fake_post)
    result = client.run_submission(
        source_code="print(sum(map(int,input().split())))",
        language_id=71,
        stdin="1 2\n",
        expected_output="3\n",
        time_limit_ms=1000,
        memory_limit_mb=128,
    )

    assert result.status_description == "Accepted"
    assert result.execution_time_ms == 21
    assert result.memory_kb == 2048
