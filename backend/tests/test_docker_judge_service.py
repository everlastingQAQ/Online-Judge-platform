from app.core.enums import JudgeStatus
from app.services.docker_judge_service import (
    CommandResult,
    _average_command_results,
    _determine_testcase_status,
    _extract_elapsed_ms,
    _extract_memory_kb,
    _is_infrastructure_failure,
    _strip_metric_markers,
)


def test_average_command_results_uses_median_time_peak_memory_and_preferred_output() -> None:
    preferred = CommandResult(
        returncode=0,
        stdout="wrong\n",
        stderr="",
        elapsed_ms=380,
        memory_kb=8600,
        timed_out=False,
    )
    results = [
        CommandResult(returncode=0, stdout="3\n", stderr="", elapsed_ms=420, memory_kb=8400, timed_out=False),
        CommandResult(returncode=0, stdout="3\n", stderr="", elapsed_ms=390, memory_kb=9100, timed_out=False),
        preferred,
    ]

    averaged = _average_command_results(results, preferred_output_result=preferred)

    assert averaged.elapsed_ms == 390
    assert averaged.memory_kb == 9100
    assert averaged.stdout == "wrong\n"


def test_determine_testcase_status_distinguishes_wa_tle_and_infra_failure() -> None:
    assert (
        _determine_testcase_status(
            CommandResult(returncode=0, stdout="4\n", stderr="", elapsed_ms=10, memory_kb=32, timed_out=False),
            "3\n",
        )
        == JudgeStatus.WA
    )
    assert (
        _determine_testcase_status(
            CommandResult(returncode=124, stdout="", stderr="Execution timed out.", elapsed_ms=1000, memory_kb=None, timed_out=True),
            "3\n",
        )
        == JudgeStatus.TLE
    )
    assert (
        _determine_testcase_status(
            CommandResult(returncode=125, stdout="", stderr="docker: cannot connect to daemon", elapsed_ms=None, memory_kb=None, timed_out=False),
            "3\n",
        )
        == JudgeStatus.RE
    )


def test_metric_marker_helpers_extract_and_hide_internal_markers() -> None:
    stderr = "compile failed\n__OJ_TIME_MS__321\n__OJ_MEMORY_KB__4096\n"

    assert _extract_elapsed_ms(stderr) == 321
    assert _extract_memory_kb(stderr) == 4096
    assert _strip_metric_markers(stderr) == "compile failed"
    assert _is_infrastructure_failure(
        CommandResult(returncode=127, stdout="", stderr="Docker CLI not found", elapsed_ms=None, memory_kb=None, timed_out=False)
    )
