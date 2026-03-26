#!/usr/bin/env python
"""Safely deduplicate imported problems.

Only remove problems when their visible statement, metadata, and full testcase set
are all identical. This avoids merging distinct problems that happen to share the
same statement text but use different hidden data.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import defaultdict
from pathlib import Path

from sqlalchemy import select

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db.session import SessionLocal
from app.models.contest_problem import ContestProblem
from app.models.problem import Problem
from app.models.submission import Submission
from app.models.test_case import TestCase


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Strictly deduplicate fully identical problems.")
    parser.add_argument("--dry-run", action="store_true", help="Only print duplicate groups, do not delete anything.")
    return parser.parse_args()


def _normalize_text(value: str | None) -> str:
    return (value or "").strip()


def _normalize_tags(problem: Problem) -> tuple[str, ...]:
    try:
      parsed = json.loads(problem.tags_raw or "[]")
    except json.JSONDecodeError:
      parsed = []
    if not isinstance(parsed, list):
      parsed = []
    return tuple(sorted(str(item).strip() for item in parsed if str(item).strip()))


def _testcase_signature(problem_id: int, testcase_map: dict[int, list[TestCase]]) -> tuple[tuple[str, str, bool], ...]:
    cases = testcase_map.get(problem_id, [])
    normalized = [
        (
            _normalize_text(case.input_data),
            _normalize_text(case.expected_output),
            bool(case.is_sample),
        )
        for case in cases
    ]
    normalized.sort()
    return tuple(normalized)


def _problem_signature(problem: Problem, testcase_map: dict[int, list[TestCase]]) -> tuple[object, ...]:
    return (
        _normalize_text(problem.title),
        _normalize_text(problem.description),
        _normalize_text(problem.input_description),
        _normalize_text(problem.output_description),
        _normalize_text(problem.sample_input),
        _normalize_text(problem.sample_output),
        str(problem.difficulty),
        _normalize_text(problem.source),
        _normalize_tags(problem),
        int(problem.time_limit_ms),
        int(problem.memory_limit_mb),
        _testcase_signature(problem.id, testcase_map),
    )


def main() -> int:
    args = parse_args()
    db = SessionLocal()
    try:
        problems = list(db.scalars(select(Problem).order_by(Problem.id.asc())))
        testcase_rows = list(db.scalars(select(TestCase).order_by(TestCase.problem_id.asc(), TestCase.id.asc())))
        testcase_map: dict[int, list[TestCase]] = defaultdict(list)
        for case in testcase_rows:
            testcase_map[case.problem_id].append(case)

        groups: dict[tuple[object, ...], list[Problem]] = {}
        for problem in problems:
            groups.setdefault(_problem_signature(problem, testcase_map), []).append(problem)

        duplicate_groups = [group for group in groups.values() if len(group) > 1]
        if not duplicate_groups:
            print("[dedupe] no strict duplicates found")
            return 0

        total_deleted = 0
        total_groups = 0
        for group in duplicate_groups:
            keep = group[0]
            duplicates = group[1:]
            duplicate_ids = [problem.id for problem in duplicates]
            total_groups += 1
            total_deleted += len(duplicate_ids)

            print(f"[dedupe] keep #{keep.id} '{keep.title}', duplicates={duplicate_ids}")
            if args.dry_run:
                continue

            for duplicate in duplicates:
                contest_links = list(
                    db.scalars(
                        select(ContestProblem)
                        .where(ContestProblem.problem_id == duplicate.id)
                        .order_by(ContestProblem.id.asc())
                    )
                )
                for link in contest_links:
                    existing_keep_link = db.scalar(
                        select(ContestProblem).where(
                            ContestProblem.contest_id == link.contest_id,
                            ContestProblem.problem_id == keep.id,
                        )
                    )
                    if existing_keep_link is not None:
                        db.delete(link)
                        continue
                    link.problem_id = keep.id
                    db.add(link)

                submissions = list(db.scalars(select(Submission).where(Submission.problem_id == duplicate.id)))
                for submission in submissions:
                    submission.problem_id = keep.id
                    db.add(submission)

                test_cases = list(db.scalars(select(TestCase).where(TestCase.problem_id == duplicate.id)))
                for test_case in test_cases:
                    db.delete(test_case)

                db.delete(duplicate)

            db.commit()

        mode = "dry-run" if args.dry_run else "done"
        print(f"[dedupe] {mode}. groups={total_groups} deleted={total_deleted}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
