"""Redis-backed submission queue and worker heartbeat utilities."""

from __future__ import annotations

import json
from datetime import datetime, timezone
import time

from app.core.config import settings


def _get_redis_client():
    """Create a Redis client on demand for queue operations."""
    import redis

    return redis.Redis.from_url(settings.redis_url, decode_responses=True)


def enqueue_submission(submission_id: int, attempt: int = 1) -> None:
    """Push one submission onto the judge queue."""
    payload = json.dumps({"submission_id": submission_id, "attempt": attempt})
    _get_redis_client().rpush(settings.judge_queue_name, payload)


def pop_submission(timeout_seconds: int = 5) -> tuple[int, int] | None:
    """Block waiting for the next submission id from the queue."""
    item = _get_redis_client().blpop(settings.judge_queue_name, timeout=timeout_seconds)
    if item is None:
        return None

    _, raw_payload = item
    payload = json.loads(raw_payload)
    return int(payload["submission_id"]), int(payload.get("attempt", 1))


def get_queue_length() -> int:
    """Return the current pending queue length."""
    return int(_get_redis_client().llen(settings.judge_queue_name))


def register_judge0_active_submission(lease_id: str) -> int:
    """Register one in-flight Judge0 submission lease and return active count."""
    client = _get_redis_client()
    _prune_stale_judge0_active_submissions(client)
    client.zadd(settings.judge0_active_submission_key, {lease_id: time.time()})
    client.expire(settings.judge0_active_submission_key, settings.judge0_active_submission_ttl_seconds)
    return int(client.zcard(settings.judge0_active_submission_key))


def unregister_judge0_active_submission(lease_id: str) -> int:
    """Remove one in-flight Judge0 submission lease and return active count."""
    client = _get_redis_client()
    client.zrem(settings.judge0_active_submission_key, lease_id)
    _prune_stale_judge0_active_submissions(client)
    return int(client.zcard(settings.judge0_active_submission_key))


def get_judge0_active_submission_count() -> int:
    """Return the number of non-stale in-flight Judge0 submissions."""
    client = _get_redis_client()
    _prune_stale_judge0_active_submissions(client)
    return int(client.zcard(settings.judge0_active_submission_key))


def get_queued_submission_ids() -> set[int]:
    """Return submission ids currently waiting in Redis."""
    raw_items = _get_redis_client().lrange(settings.judge_queue_name, 0, -1)
    queued_ids: set[int] = set()
    for raw_payload in raw_items:
        try:
            payload = json.loads(raw_payload)
            queued_ids.add(int(payload["submission_id"]))
        except Exception:
            continue
    return queued_ids


def _prune_stale_judge0_active_submissions(client) -> None:
    cutoff = time.time() - settings.judge0_active_submission_ttl_seconds
    client.zremrangebyscore(settings.judge0_active_submission_key, "-inf", cutoff)


def write_worker_heartbeat() -> None:
    """Persist a worker heartbeat timestamp in Redis."""
    _get_redis_client().set(
        settings.judge_worker_heartbeat_key,
        datetime.now(timezone.utc).isoformat(),
        ex=max(settings.judge_worker_heartbeat_timeout_seconds * 2, 10),
    )


def get_worker_heartbeat() -> datetime | None:
    """Return the latest worker heartbeat timestamp if available."""
    raw_value = _get_redis_client().get(settings.judge_worker_heartbeat_key)
    if not raw_value:
        return None
    return datetime.fromisoformat(raw_value)
