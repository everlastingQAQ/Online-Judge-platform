#!/usr/bin/env python
"""Benchmark end-to-end judging latency through the public submission API."""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

import requests


DEFAULT_CPP20_SOURCE = """#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    long long a, b;
    if (!(cin >> a >> b)) {
        return 0;
    }
    cout << (a + b) << '\\n';
    return 0;
}
"""

PENDING_STATUSES = {"PENDING", "RUNNING"}


@dataclass
class BenchmarkResult:
    index: int
    submission_id: int | None
    final_status: str
    latency_seconds: float
    judge_time_ms: int | None
    judge_memory_kb: int | None
    error: str | None = None


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Stress test judge speed through the OnlineJudge submission API.")
    parser.add_argument("--base-url", default="http://127.0.0.1:8003/api", help="API base URL, for example http://127.0.0.1:8003/api")
    parser.add_argument("--login", required=True, help="Username or email used to log in.")
    parser.add_argument("--password", required=True, help="Password used to log in.")
    problem_group = parser.add_mutually_exclusive_group(required=True)
    problem_group.add_argument("--problem-id", type=int, help="Target problem ID.")
    problem_group.add_argument("--problem-ref", help="Target problem public identifier, slug, or path like /cnb25k.")
    parser.add_argument("--contest-id", type=int, default=None, help="Optional contest ID.")
    parser.add_argument("--language", default="cpp20", help="Submission language, default: cpp20.")
    parser.add_argument("--count", type=int, default=20, help="How many submissions to create in total.")
    parser.add_argument("--concurrency", type=int, default=4, help="How many submissions to keep in flight.")
    parser.add_argument("--poll-interval", type=float, default=0.5, help="Polling interval in seconds.")
    parser.add_argument("--timeout-seconds", type=float, default=180.0, help="Per submission timeout in seconds.")
    parser.add_argument("--request-timeout", type=float, default=15.0, help="Single HTTP request timeout in seconds.")
    parser.add_argument("--submit-retries", type=int, default=8, help="How many times to retry a submission request on 429/503.")
    parser.add_argument("--retry-backoff", type=float, default=1.0, help="Base backoff seconds for retryable submission failures.")
    parser.add_argument("--source-file", help="Optional source file to submit instead of the built-in demo code.")
    parser.add_argument("--json-out", help="Optional path to write the full benchmark result as JSON.")
    return parser.parse_args()


def load_source_code(args: argparse.Namespace) -> str:
    if args.source_file:
        if args.source_file == "-":
            return sys.stdin.read()
        return Path(args.source_file).read_text(encoding="utf-8")
    if args.language == "cpp20":
        return DEFAULT_CPP20_SOURCE
    raise SystemExit("Please provide --source-file when benchmarking a language other than cpp20.")


def build_session(args: argparse.Namespace) -> requests.Session:
    token = fetch_access_token(args)
    session = requests.Session()
    session.headers.update(
        {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        }
    )
    return session


def fetch_access_token(args: argparse.Namespace) -> str:
    session = requests.Session()
    session.headers.update({"Accept": "application/json", "Content-Type": "application/json"})
    response = session.post(
        f"{args.base_url.rstrip('/')}/auth/login",
        json={"login": args.login, "password": args.password},
        timeout=args.request_timeout,
    )
    response.raise_for_status()
    payload = response.json()
    return str(payload["access_token"])


def resolve_problem_id(args: argparse.Namespace) -> int:
    if args.problem_id is not None:
        return args.problem_id

    if not args.problem_ref:
        raise SystemExit("Either --problem-id or --problem-ref is required.")

    normalized_ref = str(args.problem_ref).strip()
    if not normalized_ref:
        raise SystemExit("--problem-ref cannot be empty.")
    normalized_ref = normalized_ref.lstrip("/")

    response = requests.get(
        f"{args.base_url.rstrip('/')}/problems/{normalized_ref}",
        timeout=args.request_timeout,
        headers={"Accept": "application/json"},
    )
    response.raise_for_status()
    payload = response.json()
    problem_id = payload.get("id")
    if not isinstance(problem_id, int):
        raise SystemExit(f"Could not resolve problem id from ref: {args.problem_ref}")
    return problem_id


def submit_and_wait(
    *,
    index: int,
    args: argparse.Namespace,
    problem_id: int,
    source_code: str,
    token: str,
) -> BenchmarkResult:
    session = requests.Session()
    session.headers.update(
        {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "Authorization": f"Bearer {token}",
        }
    )
    started_at = time.perf_counter()
    submission_id: int | None = None

    try:
        submit_payload: dict[str, Any] = {
            "problem_id": problem_id,
            "language": args.language,
            "source_code": source_code,
        }
        if args.contest_id is not None:
            submit_payload["contest_id"] = args.contest_id

        submit_response = _post_submission_with_retry(session=session, args=args, payload=submit_payload)
        created = submit_response.json()
        submission_id = int(created["id"])

        deadline = time.perf_counter() + args.timeout_seconds
        while True:
            detail_response = session.get(
                f"{args.base_url.rstrip('/')}/submissions/{submission_id}",
                timeout=args.request_timeout,
            )
            detail_response.raise_for_status()
            detail = detail_response.json()
            status = str(detail.get("status") or "")
            if status not in PENDING_STATUSES:
                latency_seconds = time.perf_counter() - started_at
                return BenchmarkResult(
                    index=index,
                    submission_id=submission_id,
                    final_status=status or "UNKNOWN",
                    latency_seconds=latency_seconds,
                    judge_time_ms=detail.get("max_execution_time_ms"),
                    judge_memory_kb=detail.get("max_memory_kb"),
                )

            if time.perf_counter() >= deadline:
                raise TimeoutError(f"Submission #{submission_id} exceeded timeout {args.timeout_seconds:.1f}s")

            time.sleep(max(args.poll_interval, 0.05))
    except Exception as exc:
        latency_seconds = time.perf_counter() - started_at
        return BenchmarkResult(
            index=index,
            submission_id=submission_id,
            final_status="ERROR",
            latency_seconds=latency_seconds,
            judge_time_ms=None,
            judge_memory_kb=None,
            error=str(exc),
        )


def _post_submission_with_retry(*, session: requests.Session, args: argparse.Namespace, payload: dict[str, Any]) -> requests.Response:
    base_url = args.base_url.rstrip("/")
    last_error: Exception | None = None

    for attempt in range(1, args.submit_retries + 2):
        try:
            response = session.post(
                f"{base_url}/submissions",
                json=payload,
                timeout=args.request_timeout,
            )
            response.raise_for_status()
            return response
        except requests.HTTPError as exc:
            response = exc.response
            status_code = response.status_code if response is not None else None
            if status_code not in {429, 503} or attempt > args.submit_retries:
                raise

            retry_after = 0.0
            if response is not None:
                try:
                    retry_after = float(response.headers.get("Retry-After", "0") or 0)
                except ValueError:
                    retry_after = 0.0
            sleep_seconds = max(retry_after, args.retry_backoff * attempt)
            print(
                f"[retry] submission request hit HTTP {status_code}, "
                f"sleeping {sleep_seconds:.2f}s before retry {attempt}/{args.submit_retries}"
            )
            sys.stdout.flush()
            time.sleep(max(sleep_seconds, 0.05))
            last_error = exc
        except requests.RequestException as exc:
            if attempt > args.submit_retries:
                raise
            sleep_seconds = max(args.retry_backoff * attempt, 0.05)
            print(
                f"[retry] submission request failed: {exc}. "
                f"sleeping {sleep_seconds:.2f}s before retry {attempt}/{args.submit_retries}"
            )
            sys.stdout.flush()
            time.sleep(sleep_seconds)
            last_error = exc

    if last_error is not None:
        raise last_error
    raise RuntimeError("submission request retry loop exited unexpectedly")


def percentile(sorted_values: list[float], ratio: float) -> float | None:
    if not sorted_values:
        return None
    if len(sorted_values) == 1:
        return sorted_values[0]
    position = max(0, min(len(sorted_values) - 1, round((len(sorted_values) - 1) * ratio)))
    return sorted_values[position]


def print_summary(results: list[BenchmarkResult], total_wall_seconds: float) -> None:
    latency_values = sorted(item.latency_seconds for item in results)
    successful = [item for item in results if item.final_status != "ERROR"]
    verdict_counter = Counter(item.final_status for item in results)

    print("\n=== Judge Benchmark Summary ===")
    print(f"total submissions : {len(results)}")
    print(f"successful        : {len(successful)}")
    print(f"errors            : {len(results) - len(successful)}")
    print(f"total wall time   : {total_wall_seconds:.3f}s")
    if total_wall_seconds > 0:
        print(f"throughput        : {len(results) / total_wall_seconds:.2f} submissions/s")

    if latency_values:
        print(f"avg latency       : {statistics.mean(latency_values):.3f}s")
        print(f"median latency    : {statistics.median(latency_values):.3f}s")
        p95 = percentile(latency_values, 0.95)
        p99 = percentile(latency_values, 0.99)
        print(f"p95 latency       : {p95:.3f}s" if p95 is not None else "p95 latency       : --")
        print(f"p99 latency       : {p99:.3f}s" if p99 is not None else "p99 latency       : --")
        print(f"min/max latency   : {latency_values[0]:.3f}s / {latency_values[-1]:.3f}s")

    print("verdicts          :")
    for verdict, count in sorted(verdict_counter.items()):
        print(f"  {verdict:<14} {count}")

    print("\nPer submission:")
    for item in sorted(results, key=lambda row: row.index):
        memory_label = f"{item.judge_memory_kb} KB" if item.judge_memory_kb is not None else "--"
        time_label = f"{item.judge_time_ms} ms" if item.judge_time_ms is not None else "--"
        extra = f" error={item.error}" if item.error else ""
        print(
            f"  #{item.index:<3} submission={item.submission_id or '-':<6} "
            f"status={item.final_status:<10} latency={item.latency_seconds:.3f}s "
            f"time={time_label:<10} memory={memory_label}{extra}"
        )


def maybe_write_json(results: list[BenchmarkResult], total_wall_seconds: float, output_path: str | None) -> None:
    if not output_path:
        return
    payload = {
        "total_wall_seconds": total_wall_seconds,
        "results": [asdict(item) for item in results],
    }
    Path(output_path).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> int:
    args = parse_args()
    if args.count <= 0:
        raise SystemExit("--count must be greater than 0.")
    if args.concurrency <= 0:
        raise SystemExit("--concurrency must be greater than 0.")

    source_code = load_source_code(args)
    problem_id = resolve_problem_id(args)
    token = fetch_access_token(args)
    start_time = time.perf_counter()
    results: list[BenchmarkResult] = []

    print(f"resolved problem_id : {problem_id}")
    sys.stdout.flush()

    with ThreadPoolExecutor(max_workers=args.concurrency) as executor:
        futures = [
            executor.submit(
                submit_and_wait,
                index=index,
                args=args,
                problem_id=problem_id,
                source_code=source_code,
                token=token,
            )
            for index in range(1, args.count + 1)
        ]
        for future in as_completed(futures):
            result = future.result()
            results.append(result)
            status = result.final_status
            suffix = f" error={result.error}" if result.error else ""
            print(
                f"[{result.index}/{args.count}] submission={result.submission_id or '-'} "
                f"status={status} latency={result.latency_seconds:.3f}s{suffix}"
            )
            sys.stdout.flush()

    total_wall_seconds = time.perf_counter() - start_time
    print_summary(results, total_wall_seconds)
    maybe_write_json(results, total_wall_seconds, args.json_out)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
