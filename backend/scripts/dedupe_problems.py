#!/usr/bin/env python
"""Deduplicate imported problems that share the exact same visible statement."""

from __future__ import annotations

import sys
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


def _problem_signature(problem: Problem) -> tuple[str, str, str, str, str, str, int, int]:
    return (
        problem.title,
        problem.description,
        problem.input_description,
        problem.output_description,
        problem.sample_input,
        problem.sample_output,
        problem.time_limit_ms,
        problem.memory_limit_mb,
    )


def main() -> int:
    db = SessionLocal()
    try:
        problems = list(db.scalars(select(Problem).order_by(Problem.id.asc())))
        groups: dict[tuple[str, str, str, str, str, str, int, int], list[Problem]] = {}
        for problem in problems:
            groups.setdefault(_problem_signature(problem), []).append(problem)

        duplicate_groups = [group for group in groups.values() if len(group) > 1]
        if not duplicate_groups:
            print("[dedupe] no duplicates found")
            return 0

        total_deleted = 0
        total_groups = 0
        for group in duplicate_groups:
            keep = group[0]
            duplicates = group[1:]
            duplicate_ids = [problem.id for problem in duplicates]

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
            total_groups += 1
            total_deleted += len(duplicate_ids)
            print(f"[dedupe] kept #{keep.id} '{keep.title}', deleted {duplicate_ids}")

        print(f"[dedupe] done. groups={total_groups} deleted={total_deleted}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
