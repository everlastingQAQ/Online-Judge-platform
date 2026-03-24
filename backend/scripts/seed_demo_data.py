#!/usr/bin/env python
"""Seed demo problems and testcases for local development."""

from __future__ import annotations

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from sqlalchemy import delete, select

from app.models.contest import Contest
from app.models.contest_problem import ContestProblem
from app.models.problem import Problem
from app.models.test_case import TestCase
from app.db.session import SessionLocal


DEMO_PROBLEMS = [
    {
        "slug": "a-plus-b",
        "domjudge_problem_id": "a-plus-b",
        "title": "A + B Problem",
        "description": "给定两个整数 a 和 b，输出它们的和。",
        "input_description": "输入一行，包含两个整数 a 和 b。",
        "output_description": "输出一行，一个整数，表示 a + b 的结果。",
        "sample_input": "1 2\n",
        "sample_output": "3\n",
        "difficulty": "easy",
        "time_limit_ms": 1000,
        "memory_limit_mb": 128,
        "test_cases": [
            {"input_data": "1 2\n", "expected_output": "3\n", "is_sample": True},
            {"input_data": "100 250\n", "expected_output": "350\n", "is_sample": False},
        ],
    },
    {
        "slug": "maximum-of-three",
        "domjudge_problem_id": "maximum-of-three",
        "title": "Maximum of Three",
        "description": "输入三个整数，输出其中的最大值。",
        "input_description": "输入一行，包含三个整数 a、b、c。",
        "output_description": "输出一行，表示三者中的最大值。",
        "sample_input": "3 9 5\n",
        "sample_output": "9\n",
        "difficulty": "easy",
        "time_limit_ms": 1000,
        "memory_limit_mb": 128,
        "test_cases": [
            {"input_data": "3 9 5\n", "expected_output": "9\n", "is_sample": True},
            {"input_data": "7 4 2\n", "expected_output": "7\n", "is_sample": False},
        ],
    },
]

DEMO_CONTEST = {
    "slug": "spring-training-demo",
    "title": "Spring Training Demo Contest",
    "description": "用于演示本地比赛管理、比赛内提交和本地排行榜统计的示例比赛。",
}


def seed_problem(db, payload: dict) -> None:
    """Create or update one problem and its testcases."""
    problem = db.scalar(select(Problem).where(Problem.slug == payload["slug"]))
    testcase_payloads = payload["test_cases"]
    problem_fields = {key: value for key, value in payload.items() if key != "test_cases"}

    if problem is None:
        problem = Problem(**problem_fields)
        db.add(problem)
        db.commit()
        db.refresh(problem)
        print(f"Created problem: {problem.slug}")
    else:
        for field, value in problem_fields.items():
            setattr(problem, field, value)
        db.commit()
        db.refresh(problem)
        print(f"Updated problem: {problem.slug}")

    db.execute(delete(TestCase).where(TestCase.problem_id == problem.id))
    for testcase_payload in testcase_payloads:
        db.add(TestCase(problem_id=problem.id, **testcase_payload))
    db.commit()
    print(f"Seeded {len(testcase_payloads)} testcases for: {problem.slug}")


def main() -> None:
    """Seed the built-in demo problems."""
    db = SessionLocal()
    try:
        for payload in DEMO_PROBLEMS:
            seed_problem(db, payload)

        now = datetime.now(timezone.utc)
        contest = db.scalar(select(Contest).where(Contest.slug == DEMO_CONTEST["slug"]))
        if contest is None:
            contest = Contest(
                slug=DEMO_CONTEST["slug"],
                title=DEMO_CONTEST["title"],
                description=DEMO_CONTEST["description"],
                start_time=now - timedelta(days=1),
                end_time=now + timedelta(days=30),
                is_published=True,
            )
            db.add(contest)
            db.commit()
            db.refresh(contest)
            print(f"Created contest: {contest.slug}")
        else:
            contest.title = DEMO_CONTEST["title"]
            contest.description = DEMO_CONTEST["description"]
            contest.start_time = now - timedelta(days=1)
            contest.end_time = now + timedelta(days=30)
            contest.is_published = True
            db.commit()
            db.refresh(contest)
            print(f"Updated contest: {contest.slug}")

        db.execute(delete(ContestProblem).where(ContestProblem.contest_id == contest.id))
        demo_problem_ids = list(db.scalars(select(Problem.id).where(Problem.slug.in_([item["slug"] for item in DEMO_PROBLEMS])).order_by(Problem.id.asc())))
        for index, problem_id in enumerate(demo_problem_ids, start=1):
            db.add(ContestProblem(contest_id=contest.id, problem_id=problem_id, display_order=index))
        db.commit()
        print(f"Seeded {len(demo_problem_ids)} contest problems for: {contest.slug}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
