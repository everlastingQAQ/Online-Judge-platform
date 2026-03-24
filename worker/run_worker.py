#!/usr/bin/env python
"""Simple blocking judge worker that consumes Redis jobs."""

from __future__ import annotations

import sys
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
BACKEND_ROOT = PROJECT_ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.services.docker_judge_service import judge_submission_with_docker
from app.services.judge_queue_service import enqueue_submission, pop_submission, write_worker_heartbeat
from app.services.submission_service import mark_submission_dispatch_failed
from app.core.config import settings


def main() -> None:
    """Run the blocking worker loop forever."""
    print("[worker] waiting for judge tasks...", flush=True)
    last_heartbeat_at = 0.0
    while True:
        current_time = time.time()
        if current_time - last_heartbeat_at >= settings.judge_worker_heartbeat_interval_seconds:
            try:
                write_worker_heartbeat()
                last_heartbeat_at = current_time
            except Exception as exc:  # pragma: no cover - depends on runtime infra
                print(f"[worker] heartbeat write failed: {exc}", flush=True)

        queue_item = pop_submission(timeout_seconds=5)
        if queue_item is None:
            time.sleep(0.2)
            continue
        submission_id, attempt = queue_item

        try:
            print(
                f"[worker] picked submission #{submission_id} attempt {attempt}/{settings.judge_max_retry_attempts}",
                flush=True,
            )
            outcome = judge_submission_with_docker(submission_id)
            if outcome.retryable and attempt < settings.judge_max_retry_attempts:
                print(
                    f"[worker] requeue submission #{submission_id} after retryable failure: {outcome.message or 'unknown error'}",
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
                    f"[worker] finalized submission #{submission_id} as RE after retries exhausted",
                    flush=True,
                )
            else:
                print(f"[worker] finished submission #{submission_id}", flush=True)
        except Exception as exc:  # pragma: no cover - worker should keep running
            print(f"[worker] failed to judge submission {submission_id}: {exc}", flush=True)
            time.sleep(1)


if __name__ == "__main__":
    main()
