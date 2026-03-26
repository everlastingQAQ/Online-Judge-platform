#!/usr/bin/env python
"""Simple blocking judge worker that consumes Redis jobs."""

from __future__ import annotations

import multiprocessing as mp
import os
import sys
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


def worker_loop(worker_label: str) -> None:
    """Run one blocking worker loop forever."""
    print(f"[worker:{worker_label}] waiting for judge tasks...", flush=True)
    last_heartbeat_at = 0.0
    while True:
        current_time = time.time()
        if current_time - last_heartbeat_at >= settings.judge_worker_heartbeat_interval_seconds:
            try:
                write_worker_heartbeat()
                last_heartbeat_at = current_time
            except Exception as exc:  # pragma: no cover - depends on runtime infra
                print(f"[worker:{worker_label}] heartbeat write failed: {exc}", flush=True)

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
            if settings.judge_backend == "judge0":
                outcome = judge_submission_with_judge0(submission_id)
            else:
                outcome = judge_submission_with_docker(submission_id)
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
