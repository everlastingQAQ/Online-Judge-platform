#!/usr/bin/env python
"""Seed demo problems and testcases for local development."""

from __future__ import annotations

import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy import delete, func, select

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.models.contest import Contest
from app.models.contest_problem import ContestProblem
from app.models.problem import Problem
from app.db.session import SessionLocal
from app.schemas.problem import ProblemCreate, ProblemUpdate
from app.services.admin_problem_service import (
    create_problem_with_test_cases,
    get_problem_by_slug,
    replace_test_cases_for_problem,
    update_problem,
)
from app.services.problem_package_service import discover_problem_package_dirs, load_problem_package

SEED_DEMO_DATA_ENV = "SEED_DEMO_DATA"
DEMO_CONTEST = {
    "slug": "spring-training-demo",
    "title": "Spring Training Demo Contest",
    "description": "用于演示本地比赛管理、比赛内提交和本地排行榜统计的示例比赛。",
}
DEMO_PACKAGE_ROOT = PROJECT_ROOT / "problem_packages"


def seed_problem_payload(db, payload) -> str:
    """Create or update one demo problem from a parsed package payload."""
    existing = get_problem_by_slug(db, payload.slug)
    if existing is None:
        problem = create_problem_with_test_cases(
            db,
            ProblemCreate(**payload.model_dump(exclude={"test_cases"})),
            payload.test_cases,
        )
        print(f"Created problem: {problem.slug}")
    else:
        update_problem(db, existing, ProblemUpdate(**payload.model_dump(exclude={"test_cases"})))
        replace_test_cases_for_problem(db, existing.id, payload.test_cases)
        problem = existing
        print(f"Updated problem: {problem.slug}")
    print(f"Seeded {len(payload.test_cases)} testcases for: {problem.slug}")
    return payload.slug


def should_seed_demo_problems(db, demo_problem_slugs: list[str]) -> bool:
    """Decide whether demo problems should be injected into the current database."""
    mode = os.getenv(SEED_DEMO_DATA_ENV, "auto").strip().lower()
    if mode in {"0", "false", "no", "off"}:
        print(f"Skipped demo problem packages because {SEED_DEMO_DATA_ENV}={mode}.")
        return False
    if mode in {"1", "true", "yes", "on", "force"}:
        return True

    total_problem_count = db.scalar(select(func.count()).select_from(Problem)) or 0
    if total_problem_count == 0:
        return True

    existing_demo_count = db.scalar(
        select(func.count()).select_from(Problem).where(Problem.slug.in_(demo_problem_slugs))
    ) or 0
    if existing_demo_count > 0:
        return True

    print(
        "Skipped demo problem packages because non-demo problems already exist and no demo problems were seeded yet. "
        f"Set {SEED_DEMO_DATA_ENV}=true to force import.",
    )
    return False


def main() -> None:
    """Seed the built-in demo problems."""
    db = SessionLocal()
    try:
        if not DEMO_PACKAGE_ROOT.exists():
            print(f"Skipped demo problem packages because directory does not exist: {DEMO_PACKAGE_ROOT}")
            return

        package_dirs = discover_problem_package_dirs(DEMO_PACKAGE_ROOT)
        demo_payloads = [load_problem_package(package_dir) for package_dir in package_dirs]
        demo_problem_slugs = [payload.slug for payload in demo_payloads]
        if not should_seed_demo_problems(db, demo_problem_slugs):
            return

        demo_problem_slugs = [seed_problem_payload(db, payload) for payload in demo_payloads]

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

        demo_problem_ids = list(db.scalars(select(Problem.id).where(Problem.slug.in_(demo_problem_slugs)).order_by(Problem.id.asc())))
        for index, problem_id in enumerate(demo_problem_ids, start=1):
            db.add(ContestProblem(contest_id=contest.id, problem_id=problem_id, display_order=index))
        db.commit()
        print(f"Seeded {len(demo_problem_ids)} contest problems for: {contest.slug}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
