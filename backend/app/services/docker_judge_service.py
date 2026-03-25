"""Docker-based runner used by the local worker process."""

from __future__ import annotations

import math
import re
import shlex
import shutil
import statistics
import subprocess
import threading
import time
from dataclasses import dataclass
from pathlib import Path
from tempfile import mkdtemp

from sqlalchemy import delete, select
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.enums import JudgeStatus, ProgrammingLanguage
from app.db.session import SessionLocal
from app.models.judge_result import JudgeResult
from app.models.submission import Submission
from app.models.test_case import TestCase

_IMAGE_CACHE_LOCK = threading.Lock()
_AVAILABLE_IMAGES: set[str] = set()


@dataclass
class CommandResult:
    """One sandbox command execution result."""

    returncode: int
    stdout: str
    stderr: str
    elapsed_ms: int | None
    memory_kb: int | None
    timed_out: bool


@dataclass
class JudgeExecutionOutcome:
    """Final worker outcome for one submission judgement attempt."""

    finalized: bool
    retryable: bool
    message: str | None = None


def _resolve_docker_binary() -> str | None:
    """Resolve the docker CLI path for both local and containerized workers."""
    configured = settings.judge_docker_binary.strip()
    candidates = [configured] if configured else []
    candidates.extend(
        [
            "docker",
            "docker.io",
            "/usr/bin/docker",
            "/usr/bin/docker.io",
            "/usr/local/bin/docker",
        ]
    )

    seen: set[str] = set()
    for candidate in candidates:
        if not candidate or candidate in seen:
            continue
        seen.add(candidate)
        if "/" in candidate:
            if Path(candidate).exists():
                return candidate
            continue
        resolved = shutil.which(candidate)
        if resolved:
            return resolved
    return None


def judge_submission_with_docker(submission_id: int) -> JudgeExecutionOutcome:
    """Compile and run one submission inside Docker sandboxes."""
    db = SessionLocal()
    workspace_path: Path | None = None
    try:
        submission = db.scalar(
            select(Submission)
            .options(selectinload(Submission.problem))
            .where(Submission.id == submission_id)
        )
        if submission is None:
            return JudgeExecutionOutcome(finalized=True, retryable=False)

        test_cases = list(
            db.scalars(
                select(TestCase)
                .where(TestCase.problem_id == submission.problem_id)
                .order_by(TestCase.id.asc())
            )
        )
        if not test_cases:
            _mark_submission_failure(db, submission, "No test cases found for this problem.")
            return JudgeExecutionOutcome(finalized=True, retryable=False)

        submission.status = JudgeStatus.RUNNING
        db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission_id))
        db.commit()

        workspace_root = Path(settings.judge_workdir_root)
        workspace_root.mkdir(parents=True, exist_ok=True)
        workspace_path = Path(mkdtemp(prefix=f"submission_{submission_id}_", dir=workspace_root))
        _prepare_submission_files(workspace_path, submission.language, submission.source_code)

        compile_result = _compile_submission(workspace_path, submission.language)
        if compile_result is not None:
            print(
                f"[judge] submission #{submission_id} compile failed: returncode={compile_result.returncode} timed_out={compile_result.timed_out}",
                flush=True,
            )
            if compile_result.stderr:
                print(f"[judge] compile stderr: {compile_result.stderr}", flush=True)
            if _is_infrastructure_failure(compile_result):
                return JudgeExecutionOutcome(
                    finalized=False,
                    retryable=True,
                    message=compile_result.stderr or "Judge sandbox failed during compile stage.",
                )
            _mark_compile_error(db, submission, compile_result)
            return JudgeExecutionOutcome(finalized=True, retryable=False)

        final_status = JudgeStatus.AC
        for index, test_case in enumerate(test_cases, start=1):
            run_result = _run_test_case(
                workspace_path=workspace_path,
                language=submission.language,
                test_case=test_case,
                time_limit_ms=submission.problem.time_limit_ms,
                memory_limit_mb=submission.problem.memory_limit_mb or settings.judge_memory_limit_mb_default,
            )
            testcase_status = _determine_testcase_status(
                run_result,
                test_case.expected_output,
                submission.problem.time_limit_ms,
            )
            print(
                f"[judge] submission #{submission_id} testcase #{index}: returncode={run_result.returncode} timed_out={run_result.timed_out} status={testcase_status.value}",
                flush=True,
            )
            if run_result.stderr:
                print(f"[judge] testcase #{index} stderr: {run_result.stderr}", flush=True)
            if run_result.stdout:
                print(f"[judge] testcase #{index} stdout: {run_result.stdout}", flush=True)
            if _is_infrastructure_failure(run_result):
                return JudgeExecutionOutcome(
                    finalized=False,
                    retryable=True,
                    message=run_result.stderr or f"Judge sandbox failed during testcase #{index}.",
                )
            db.add(
                JudgeResult(
                    submission_id=submission.id,
                    testcase_index=index,
                    status=testcase_status,
                    execution_time_ms=run_result.elapsed_ms,
                    memory_kb=run_result.memory_kb,
                    stdout=run_result.stdout,
                    stderr=run_result.stderr,
                )
            )
            if testcase_status != JudgeStatus.AC and final_status == JudgeStatus.AC:
                final_status = testcase_status

        submission.status = final_status
        print(f"[judge] submission #{submission_id} final status: {final_status.value}", flush=True)
        db.commit()
        return JudgeExecutionOutcome(finalized=True, retryable=False)
    except Exception as exc:
        db.rollback()
        return JudgeExecutionOutcome(finalized=False, retryable=True, message=f"Judge worker failed: {exc}")
    finally:
        db.close()
        if workspace_path is not None:
            shutil.rmtree(workspace_path, ignore_errors=True)


def _prepare_submission_files(workspace_path: Path, language: ProgrammingLanguage, source_code: str) -> None:
    """Write the submission source code to the workspace."""
    workspace_path.mkdir(parents=True, exist_ok=True)
    workspace_path.chmod(0o777)
    filename_map = {
        ProgrammingLanguage.C11: "main.c",
        ProgrammingLanguage.CPP20: "main.cpp",
        ProgrammingLanguage.CSHARP: "Program.cs",
        ProgrammingLanguage.GO: "main.go",
        ProgrammingLanguage.JAVA17: "Main.java",
        ProgrammingLanguage.JAVASCRIPT: "main.js",
        ProgrammingLanguage.KOTLIN: "Main.kt",
        ProgrammingLanguage.PHP: "main.php",
        ProgrammingLanguage.PYTHON311: "main.py",
        ProgrammingLanguage.RUST: "main.rs",
    }
    filename = filename_map[language]
    source_path = workspace_path / filename
    source_path.write_text(source_code, encoding="utf-8")
    source_path.chmod(0o666)
    if language == ProgrammingLanguage.CSHARP:
        project_path = workspace_path / "OjApp.csproj"
        project_path.write_text(
            """<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>disable</Nullable>
    <LangVersion>latest</LangVersion>
  </PropertyGroup>
</Project>
""",
            encoding="utf-8",
        )
        project_path.chmod(0o666)


def _compile_submission(workspace_path: Path, language: ProgrammingLanguage) -> CommandResult | None:
    """Compile or syntax-check the submission. Return a failure result when compile fails."""
    if language == ProgrammingLanguage.C11:
        result = _run_container_command(
            image=settings.judge_docker_c_image,
            workspace_path=workspace_path,
            command=["gcc", "-std=c11", "-O2", "-pipe", "main.c", "-o", "main"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.CSHARP:
        result = _run_container_command(
            image=settings.judge_docker_csharp_image,
            workspace_path=workspace_path,
            command=["dotnet", "build", "OjApp.csproj", "-c", "Release", "-o", "out", "--nologo"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.GO:
        result = _run_container_command(
            image=settings.judge_docker_go_image,
            workspace_path=workspace_path,
            command=["go", "build", "-o", "main", "main.go"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.PYTHON311:
        result = _run_container_command(
            image=settings.judge_docker_python_image,
            workspace_path=workspace_path,
            command=["python", "-m", "py_compile", "main.py"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.CPP20:
        result = _run_container_command(
            image=settings.judge_docker_cpp_image,
            workspace_path=workspace_path,
            command=["g++", "-std=c++20", "-O2", "-pipe", "main.cpp", "-o", "main"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.JAVA17:
        result = _run_container_command(
            image=settings.judge_docker_java_image,
            workspace_path=workspace_path,
            command=["javac", "-encoding", "UTF-8", "Main.java"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=max(settings.judge_memory_limit_mb_default, settings.judge_java_memory_floor_mb),
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.JAVASCRIPT:
        result = _run_container_command(
            image=settings.judge_docker_javascript_image,
            workspace_path=workspace_path,
            command=["node", "--check", "main.js"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.KOTLIN:
        result = _run_container_command(
            image=settings.judge_docker_kotlin_image,
            workspace_path=workspace_path,
            command=["kotlinc", "Main.kt", "-include-runtime", "-d", "main.jar"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=max(settings.judge_memory_limit_mb_default, settings.judge_java_memory_floor_mb),
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.PHP:
        result = _run_container_command(
            image=settings.judge_docker_php_image,
            workspace_path=workspace_path,
            command=["php", "-l", "main.php"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    if language == ProgrammingLanguage.RUST:
        result = _run_container_command(
            image=settings.judge_docker_rust_image,
            workspace_path=workspace_path,
            command=["rustc", "-O", "main.rs", "-o", "main"],
            timeout_seconds=settings.judge_compile_timeout_seconds,
            memory_limit_mb=settings.judge_memory_limit_mb_default,
        )
        return None if result.returncode == 0 and not result.timed_out else result

    raise ValueError(f"Unsupported language: {language}")


def _run_test_case(
    workspace_path: Path,
    language: ProgrammingLanguage,
    test_case: TestCase,
    time_limit_ms: int,
    memory_limit_mb: int,
) -> CommandResult:
    """Run one testcase multiple times and average stable performance metrics."""
    runs_per_testcase = max(1, settings.judge_runs_per_testcase)
    successful_results: list[CommandResult] = []
    first_wrong_answer_result: CommandResult | None = None

    for _ in range(runs_per_testcase):
        run_result = _run_test_case_once(
            workspace_path=workspace_path,
            language=language,
            test_case=test_case,
            time_limit_ms=time_limit_ms,
            memory_limit_mb=memory_limit_mb,
        )
        if run_result.timed_out or _is_infrastructure_failure(run_result) or run_result.returncode != 0:
            return run_result

        successful_results.append(run_result)
        if (
            first_wrong_answer_result is None
            and _normalize_output(run_result.stdout) != _normalize_output(test_case.expected_output)
        ):
            first_wrong_answer_result = run_result

    return _average_command_results(
        successful_results,
        preferred_output_result=first_wrong_answer_result,
    )


def _run_test_case_once(
    workspace_path: Path,
    language: ProgrammingLanguage,
    test_case: TestCase,
    time_limit_ms: int,
    memory_limit_mb: int,
) -> CommandResult:
    """Run one testcase inside Docker with stdin/stdout files."""
    if language == ProgrammingLanguage.PYTHON311:
        image = settings.judge_docker_python_image
        command = ["python", "main.py"]
    elif language == ProgrammingLanguage.JAVA17:
        image = settings.judge_docker_java_image
        command = shlex.split(_java_runtime_command(memory_limit_mb=memory_limit_mb, entry="-cp . Main"))
    elif language == ProgrammingLanguage.C11:
        image = settings.judge_docker_c_image
        command = ["./main"]
    elif language == ProgrammingLanguage.CSHARP:
        image = settings.judge_docker_csharp_image
        command = ["dotnet", "out/OjApp.dll"]
    elif language == ProgrammingLanguage.GO:
        image = settings.judge_docker_go_image
        command = ["./main"]
    elif language == ProgrammingLanguage.JAVASCRIPT:
        image = settings.judge_docker_javascript_image
        command = ["node", "main.js"]
    elif language == ProgrammingLanguage.KOTLIN:
        image = settings.judge_docker_kotlin_image
        command = shlex.split(_java_runtime_command(memory_limit_mb=memory_limit_mb, entry="-jar main.jar"))
    elif language == ProgrammingLanguage.PHP:
        image = settings.judge_docker_php_image
        command = ["php", "main.php"]
    elif language == ProgrammingLanguage.RUST:
        image = settings.judge_docker_rust_image
        command = ["./main"]
    else:
        image = settings.judge_docker_cpp_image
        command = ["./main"]

    timeout_seconds = max(1, math.ceil(time_limit_ms / 1000)) + settings.judge_run_extra_timeout_seconds
    result = _run_container_command(
        image=image,
        workspace_path=workspace_path,
        command=command,
        timeout_seconds=timeout_seconds,
        memory_limit_mb=_effective_memory_limit_mb(language=language, memory_limit_mb=memory_limit_mb),
        stdin_text=test_case.input_data,
    )
    return result


def _effective_memory_limit_mb(language: ProgrammingLanguage, memory_limit_mb: int) -> int:
    """Reserve enough memory headroom for managed runtimes like the JVM."""
    if language in {ProgrammingLanguage.JAVA17, ProgrammingLanguage.KOTLIN, ProgrammingLanguage.CSHARP}:
        return max(memory_limit_mb, settings.judge_java_memory_floor_mb)
    return memory_limit_mb


def _java_runtime_command(*, memory_limit_mb: int, entry: str) -> str:
    """Build a JVM command line with conservative startup settings for OJ runs."""
    effective_limit_mb = max(memory_limit_mb, settings.judge_java_memory_floor_mb)
    heap_limit_mb = max(128, effective_limit_mb - settings.judge_java_heap_reserve_mb)
    return (
        "java "
        f"-Xms32m -Xmx{heap_limit_mb}m "
        "-XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Dfile.encoding=UTF-8 "
        f"{entry}"
    )


def _average_command_results(
    results: list[CommandResult],
    preferred_output_result: CommandResult | None = None,
) -> CommandResult:
    """Summarize stable testcase runs for display and aggregation."""
    if not results:
        return CommandResult(
            returncode=1,
            stdout="",
            stderr="No successful testcase runs were recorded.",
            elapsed_ms=None,
            memory_kb=None,
            timed_out=False,
        )

    reference = preferred_output_result or results[-1]
    elapsed_values = [result.elapsed_ms for result in results if result.elapsed_ms is not None]
    memory_values = [result.memory_kb for result in results if result.memory_kb is not None]

    return CommandResult(
        returncode=reference.returncode,
        stdout=reference.stdout,
        stderr=reference.stderr,
        elapsed_ms=round(statistics.median(elapsed_values)) if elapsed_values else None,
        memory_kb=max(memory_values) if memory_values else None,
        timed_out=False,
    )


def _run_container_command(
    image: str,
    workspace_path: Path,
    command: list[str],
    timeout_seconds: int,
    memory_limit_mb: int,
    stdin_text: str | None = None,
) -> CommandResult:
    """Execute one command inside an isolated Docker container."""
    docker_binary = _resolve_docker_binary()
    if docker_binary is None:
        return CommandResult(
            returncode=127,
            stdout="",
            stderr=(
                "Docker CLI not found in worker environment. "
                "Set JUDGE_DOCKER_BINARY or install docker/docker.io."
            ),
            elapsed_ms=None,
            memory_kb=None,
            timed_out=False,
        )

    image_error = _ensure_image_available(docker_binary=docker_binary, image=image)
    if image_error is not None:
        return CommandResult(
            returncode=125,
            stdout="",
            stderr=image_error,
            elapsed_ms=None,
            memory_kb=None,
            timed_out=False,
        )

    wrapped_command = _wrap_command_for_metrics(command)

    docker_command = [
        docker_binary,
        "run",
        "--rm",
        "-i",
        "--network",
        "none",
        "--user",
        f"{settings.judge_runner_uid}:{settings.judge_runner_gid}",
        "--cpus",
        str(settings.judge_runner_cpus),
        "--memory",
        f"{memory_limit_mb}m",
        "--memory-swap",
        f"{memory_limit_mb}m",
        "--pids-limit",
        str(settings.judge_runner_pids_limit),
        "--cap-drop",
        "ALL",
        "--security-opt",
        "no-new-privileges:true",
        "--ulimit",
        f"nofile={settings.judge_runner_nofile_limit}:{settings.judge_runner_nofile_limit}",
        "--read-only",
        "--tmpfs",
        f"/tmp:rw,noexec,nosuid,nodev,size={settings.judge_runner_tmpfs_size_mb}m",
        "--tmpfs",
        f"/run:rw,noexec,nosuid,nodev,size=16m",
        "--mount",
        f"type=bind,source={workspace_path},target=/workspace",
        "--env",
        "HOME=/tmp",
        "--env",
        "TMPDIR=/tmp",
        "-v",
        "/etc/localtime:/etc/localtime:ro",
        "--workdir",
        "/workspace",
        image,
        "sh",
        "-c",
        wrapped_command,
    ]
    seccomp_profile_path = settings.judge_seccomp_profile_path.strip()
    if seccomp_profile_path:
        docker_command[2:2] = ["--security-opt", f"seccomp={seccomp_profile_path}"]

    start_time = time.monotonic()
    try:
        completed = subprocess.run(
            docker_command,
            capture_output=True,
            input=stdin_text,
            text=True,
            timeout=timeout_seconds,
            check=False,
        )
        host_elapsed_ms = int((time.monotonic() - start_time) * 1000)
        stderr_text = completed.stderr or ""
        return CommandResult(
            returncode=completed.returncode,
            stdout=completed.stdout,
            stderr=_strip_metric_markers(stderr_text),
            elapsed_ms=_extract_elapsed_ms(stderr_text) or host_elapsed_ms,
            memory_kb=_extract_memory_kb(stderr_text),
            timed_out=False,
        )
    except subprocess.TimeoutExpired as exc:
        elapsed_ms = int((time.monotonic() - start_time) * 1000)
        return CommandResult(
            returncode=124,
            stdout=(exc.stdout or "") if isinstance(exc.stdout, str) else "",
            stderr=(exc.stderr or "") if isinstance(exc.stderr, str) else "Execution timed out.",
            elapsed_ms=elapsed_ms,
            memory_kb=None,
            timed_out=True,
        )


def _ensure_image_available(*, docker_binary: str, image: str) -> str | None:
    """Make the language image available before timed compile/run steps begin."""
    with _IMAGE_CACHE_LOCK:
        if image in _AVAILABLE_IMAGES:
            return None

    inspect_result = subprocess.run(
        [docker_binary, "image", "inspect", image],
        capture_output=True,
        text=True,
        check=False,
    )
    if inspect_result.returncode == 0:
        with _IMAGE_CACHE_LOCK:
            _AVAILABLE_IMAGES.add(image)
        return None

    try:
        pull_result = subprocess.run(
            [docker_binary, "pull", image],
            capture_output=True,
            text=True,
            timeout=settings.judge_image_pull_timeout_seconds,
            check=False,
        )
    except subprocess.TimeoutExpired:
        return f"Image pull timed out for {image}."

    if pull_result.returncode != 0:
        stderr = (pull_result.stderr or "").strip()
        stdout = (pull_result.stdout or "").strip()
        detail = stderr or stdout or f"Unable to pull image {image}."
        return detail

    with _IMAGE_CACHE_LOCK:
        _AVAILABLE_IMAGES.add(image)
    return None


def _wrap_command_for_metrics(command: list[str]) -> str:
    """Wrap commands so the sandbox reports peak memory usage back to the worker."""
    joined_command = shlex.join(command)
    return (
        "start_ms=$(date +%s%3N 2>/dev/null || echo ''); "
        f"{joined_command}; "
        "exit_code=$?; "
        "end_ms=$(date +%s%3N 2>/dev/null || echo ''); "
        "if [ -n \"$start_ms\" ] && [ -n \"$end_ms\" ]; then "
        "echo \"__OJ_TIME_MS__$((end_ms - start_ms))\" 1>&2; "
        "fi; "
        "peak=$(cat /sys/fs/cgroup/memory.peak 2>/dev/null || "
        "cat /sys/fs/cgroup/memory.max_usage_in_bytes 2>/dev/null || echo ''); "
        "if [ -n \"$peak\" ]; then "
        "echo \"__OJ_MEMORY_KB__$((peak / 1024))\" 1>&2; "
        "fi; "
        "exit $exit_code"
    )


def _extract_memory_kb(stderr: str) -> int | None:
    """Parse internal peak memory markers from docker stderr."""
    matched = re.search(r"__OJ_MEMORY_KB__(\d+)", stderr)
    if not matched:
        return None
    return int(matched.group(1))


def _extract_elapsed_ms(stderr: str) -> int | None:
    """Parse internal runtime markers from docker stderr."""
    matched = re.search(r"__OJ_TIME_MS__(\d+)", stderr)
    if not matched:
        return None
    return int(matched.group(1))


def _strip_metric_markers(stderr: str) -> str:
    """Hide internal metric markers from user-facing stderr."""
    cleaned = re.sub(r"__OJ_MEMORY_KB__\d+\n?", "", stderr)
    cleaned = re.sub(r"__OJ_TIME_MS__\d+\n?", "", cleaned)
    return cleaned.strip()


def _determine_testcase_status(
    result: CommandResult,
    expected_output: str,
    time_limit_ms: int,
) -> JudgeStatus:
    """Map one testcase execution result to a local verdict."""
    if result.timed_out:
        return JudgeStatus.TLE
    if result.elapsed_ms is not None and result.elapsed_ms > time_limit_ms:
        return JudgeStatus.TLE
    if _is_infrastructure_failure(result):
        return JudgeStatus.RE
    if result.returncode != 0:
        return JudgeStatus.RE
    if _normalize_output(result.stdout) != _normalize_output(expected_output):
        return JudgeStatus.WA
    return JudgeStatus.AC


def _is_infrastructure_failure(result: CommandResult) -> bool:
    """Return whether the compile step failed because Docker or the sandbox itself failed."""
    stderr = (result.stderr or "").lower()
    infrastructure_markers = [
        "docker cli not found",
        "cannot connect to the docker daemon",
        "permission denied",
        "docker: ",
        "unable to find image",
        "pull access denied",
        "no such image",
        "executable file not found",
        "cannot create",
        "can't create",
        "text file busy",
        "read-only file system",
    ]
    if result.returncode in {125, 126, 127}:
        return True
    return any(marker in stderr for marker in infrastructure_markers)


def _normalize_output(value: str) -> str:
    """Normalize trailing spaces and line endings before comparison."""
    normalized = value.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in normalized.split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def _mark_compile_error(db, submission: Submission, compile_result: CommandResult) -> None:
    """Write a compile error result for one submission."""
    submission.status = JudgeStatus.CE
    db.execute(delete(JudgeResult).where(JudgeResult.submission_id == submission.id))
    db.add(
        JudgeResult(
            submission_id=submission.id,
            testcase_index=1,
            status=JudgeStatus.CE,
            execution_time_ms=compile_result.elapsed_ms,
            memory_kb=compile_result.memory_kb,
            stdout=compile_result.stdout,
            stderr=compile_result.stderr or "Compilation failed.",
        )
    )
    db.commit()


def _mark_submission_failure(db, submission: Submission, message: str) -> None:
    """Mark infrastructure-level failures as runtime errors in local records."""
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
