#!/usr/bin/env python
"""Simple blocking judge worker that consumes Redis jobs."""

from __future__ import annotations

import multiprocessing as mp
import os
from queue import Empty
import sys
import threading
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = PROJECT_ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.services.docker_judge_service import judge_submission_with_docker
from app.services.judge0_service import judge_submission_with_judge0
from app.services.judge_queue_service import enqueue_submission, pop_submission, write_worker_heartbeat
from app.services.submission_service import mark_submission_dispatch_failed, recover_unfinished_submissions
from app.core.config import settings


class WorkerJudgeOutcome:
    """Lightweight, pickle-friendly worker outcome wrapper."""

    def __init__(self, *, finalized: bool, retryable: bool, message: str | None = None) -> None:
        self.finalized = finalized
        self.retryable = retryable
        self.message = message


def _heartbeat_loop(worker_label: str) -> None:
    """Continuously publish worker heartbeats even while a judge task is running."""
    while True:
        try:
            write_worker_heartbeat()
        except Exception as exc:  # pragma: no cover - depends on runtime infra
            print(f"[worker:{worker_label}] heartbeat write failed: {exc}", flush=True)
        time.sleep(max(settings.judge_worker_heartbeat_interval_seconds, 1))


def _judge_submission_entrypoint(result_queue, judge_backend: str, submission_id: int) -> None:
    """Run one submission in an isolated subprocess and send the outcome back."""
    try:
        if judge_backend == "judge0":
            outcome = judge_submission_with_judge0(submission_id)
        else:
            outcome = judge_submission_with_docker(submission_id)
        result_queue.put(
            {
                "finalized": outcome.finalized,
                "retryable": outcome.retryable,
                "message": outcome.message,
            }
        )
    except Exception as exc:  # pragma: no cover - safety net around child process work
        result_queue.put(
            {
                "finalized": False,
                "retryable": True,
                "message": f"Judge subprocess crashed: {exc}",
            }
        )


def _get_submission_timeout_seconds() -> int:
    """Return the hard timeout for one submission inside the worker."""
    if settings.judge_backend == "judge0":
        return max(settings.judge0_wait_timeout_seconds + 30, 120)
    return max(settings.judge_compile_timeout_seconds + settings.judge_run_extra_timeout_seconds + 30, 120)


def _run_submission_with_timeout(submission_id: int) -> WorkerJudgeOutcome:
    """Execute one submission in a child process and kill it if it overstays."""
    ctx = mp.get_context("spawn")
    result_queue = ctx.Queue(maxsize=1)
    process = ctx.Process(
        target=_judge_submission_entrypoint,
        args=(result_queue, settings.judge_backend, submission_id),
        daemon=False,
    )
    process.start()

    timeout_seconds = _get_submission_timeout_seconds()
    process.join(timeout_seconds)
    if process.is_alive():
        process.terminate()
        process.join(5)
        if process.is_alive():  # pragma: no cover - rare fallback
            process.kill()
            process.join(5)
        return WorkerJudgeOutcome(
            finalized=False,
            retryable=True,
            message=f"Submission exceeded worker hard timeout of {timeout_seconds} seconds.",
        )

    try:
        payload = result_queue.get_nowait()
    except Empty:
        return WorkerJudgeOutcome(
            finalized=False,
            retryable=True,
            message=f"Judge subprocess exited with code {process.exitcode} without reporting an outcome.",
        )
    finally:
        result_queue.close()
        result_queue.join_thread()

    return WorkerJudgeOutcome(
        finalized=bool(payload.get("finalized")),
        retryable=bool(payload.get("retryable")),
        message=payload.get("message"),
    )


def worker_loop(worker_label: str) -> None:
    """Run one blocking worker loop forever."""
    print(f"[worker:{worker_label}] waiting for judge tasks...", flush=True)
    heartbeat_thread = threading.Thread(
        target=_heartbeat_loop,
        args=(worker_label,),
        daemon=True,
        name=f"worker-heartbeat-{worker_label}",
    )
    heartbeat_thread.start()
    while True:
        queue_item = pop_submission(timeout_seconds=5)
        if queue_item is None:
            time.sleep(0.2)
            continue
        submission_id, attempt = queue_item

        try:
            print(
                f"[worker:{worker_label}] picked submission #{submission_id} attempt {attempt}/{settings.judge_max_retry_attempts}",
                flush=True,
            )
            outcome = _run_submission_with_timeout(submission_id)
            if outcome.retryable and attempt < settings.judge_max_retry_attempts:
                print(
                    f"[worker:{worker_label}] requeue submission #{submission_id} after retryable failure: {outcome.message or 'unknown error'}",
                    flush=True,
                )
                enqueue_submission(submission_id, attempt=attempt + 1)
                continue

            if outcome.retryable and not outcome.finalized:
                mark_submission_dispatch_failed(
                    submission_id,
                    outcome.message or "Judge worker failed after retry attempts.",
                )
                print(
                    f"[worker:{worker_label}] finalized submission #{submission_id} as RE after retries exhausted",
                    flush=True,
                )
            else:
                print(f"[worker:{worker_label}] finished submission #{submission_id}", flush=True)
        except Exception as exc:  # pragma: no cover - worker should keep running
            print(f"[worker:{worker_label}] failed to judge submission {submission_id}: {exc}", flush=True)
            time.sleep(1)


def main() -> None:
    """Run one or more worker loops."""
    try:
        recovered_count = recover_unfinished_submissions()
        if recovered_count:
            print(f"[worker] recovered {recovered_count} unfinished submissions back into queue", flush=True)
    except Exception as exc:  # pragma: no cover - depends on runtime infra
        print(f"[worker] startup recovery failed: {exc}", flush=True)

    default_concurrency = max(1, min(4, os.cpu_count() or 1))
    concurrency = max(1, int(os.getenv("WORKER_CONCURRENCY", str(default_concurrency))))
    if concurrency == 1:
        worker_loop("1")
        return

    print(f"[worker] starting {concurrency} worker processes", flush=True)
    ctx = mp.get_context("spawn")
    processes: list[mp.Process] = []
    for index in range(concurrency):
        process = ctx.Process(target=worker_loop, args=(str(index + 1),), daemon=False)
        process.start()
        processes.append(process)

    for process in processes:
        process.join()


if __name__ == "__main__":
    main()
