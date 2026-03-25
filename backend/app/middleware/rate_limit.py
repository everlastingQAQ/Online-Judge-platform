"""Simple Redis-backed request rate limiting middleware."""

from __future__ import annotations

import re
import threading
import time
from dataclasses import dataclass
from typing import Pattern

from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import settings
from app.core.security import decode_access_token
from app.services.judge_queue_service import _get_redis_client


@dataclass(frozen=True)
class RateLimitRule:
    """One request rate limit rule."""

    name: str
    method: str
    path_pattern: Pattern[str]
    limit: int
    window_seconds: int
    prefer_user_scope: bool = False


class _MemoryRateStore:
    """Small in-process fallback when Redis is unavailable."""

    def __init__(self) -> None:
        self._entries: dict[str, tuple[int, float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, window_seconds: int) -> tuple[int, int]:
        now = time.time()
        with self._lock:
            count, expires_at = self._entries.get(key, (0, now + window_seconds))
            if expires_at <= now:
                count = 0
                expires_at = now + window_seconds
            count += 1
            self._entries[key] = (count, expires_at)
            retry_after = max(1, int(expires_at - now))
            return count, retry_after


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Apply a few coarse anti-abuse limits to sensitive write endpoints."""

    _memory_store = _MemoryRateStore()

    def __init__(self, app) -> None:
        super().__init__(app)
        self.rules = [
            RateLimitRule(
                name="login",
                method="POST",
                path_pattern=re.compile(r"^/api/auth/login$"),
                limit=settings.rate_limit_login_limit,
                window_seconds=settings.rate_limit_login_window_seconds,
            ),
            RateLimitRule(
                name="register",
                method="POST",
                path_pattern=re.compile(r"^/api/auth/register$"),
                limit=settings.rate_limit_register_limit,
                window_seconds=settings.rate_limit_register_window_seconds,
            ),
            RateLimitRule(
                name="submission",
                method="POST",
                path_pattern=re.compile(r"^/api/submissions$"),
                limit=settings.rate_limit_submission_limit,
                window_seconds=settings.rate_limit_submission_window_seconds,
                prefer_user_scope=True,
            ),
            RateLimitRule(
                name="contest-register",
                method="POST",
                path_pattern=re.compile(r"^/api/contests/\d+/register$"),
                limit=settings.rate_limit_contest_register_limit,
                window_seconds=settings.rate_limit_contest_register_window_seconds,
                prefer_user_scope=True,
            ),
        ]

    async def dispatch(self, request, call_next):
        if not settings.rate_limit_enabled:
            return await call_next(request)

        rule = self._match_rule(request.method, request.url.path)
        if rule is None:
            return await call_next(request)

        actor = self._resolve_actor(request, rule.prefer_user_scope)
        key = f"oj:rate_limit:{rule.name}:{actor}"
        current_count, retry_after = self._hit(key, rule.window_seconds)
        if current_count > rule.limit:
            return JSONResponse(
                status_code=429,
                content={"detail": f"请求过于频繁，请 {retry_after} 秒后再试"},
                headers={"Retry-After": str(retry_after)},
            )

        return await call_next(request)

    def _match_rule(self, method: str, path: str) -> RateLimitRule | None:
        for rule in self.rules:
            if method.upper() == rule.method and rule.path_pattern.match(path):
                return rule
        return None

    def _resolve_actor(self, request, prefer_user_scope: bool) -> str:
        ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "unknown")
        if not prefer_user_scope:
            return f"ip:{ip}"

        auth_header = request.headers.get("authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header.split(" ", 1)[1].strip()
            try:
                payload = decode_access_token(token)
                subject = str(payload.get("sub", "")).strip()
                if subject:
                    return f"user:{subject}"
            except Exception:
                pass
        return f"ip:{ip}"

    def _hit(self, key: str, window_seconds: int) -> tuple[int, int]:
        try:
            client = _get_redis_client()
            current_count = int(client.incr(key))
            if current_count == 1:
                client.expire(key, window_seconds)
            ttl = int(client.ttl(key))
            retry_after = max(1, ttl if ttl > 0 else window_seconds)
            return current_count, retry_after
        except Exception:
            return self._memory_store.hit(key, window_seconds)
