#!/usr/bin/env python
"""Normalize and clean problem tags stored in problems.tags_raw.

This project does not have a standalone tag table. Tags are derived from
problem records, so there are no separate "orphan tag" rows to delete.
What we can safely clean is the tag payload on each problem itself.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from sqlalchemy import select

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db.session import SessionLocal
from app.models.problem import Problem


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Clean invalid, blank, and duplicate tags from problems.tags_raw."
    )
    parser.add_argument("--dry-run", action="store_true", help="Only print planned changes.")
    return parser.parse_args()


def _normalize_tags(raw_value: str | None) -> list[str]:
    try:
        parsed = json.loads(raw_value or "[]")
    except json.JSONDecodeError:
        parsed = []

    if not isinstance(parsed, list):
        parsed = []

    normalized: list[str] = []
    seen: set[str] = set()
    for item in parsed:
        tag = str(item).strip().lower()
        if not tag or tag in seen:
            continue
        seen.add(tag)
        normalized.append(tag)
    return normalized


def main() -> int:
    args = parse_args()
    db = SessionLocal()
    try:
        problems = list(db.scalars(select(Problem).order_by(Problem.id.asc())))
        changed_count = 0
        used_tags: set[str] = set()

        print("[tags] this project has no standalone tag table; tags are derived from problems.tags_raw")

        for problem in problems:
            normalized_tags = _normalize_tags(problem.tags_raw)
            normalized_raw = json.dumps(normalized_tags, ensure_ascii=True)
            used_tags.update(normalized_tags)

            if (problem.tags_raw or "[]") == normalized_raw:
                continue

            changed_count += 1
            print(
                f"[tags] problem #{problem.id} '{problem.title}': "
                f"{problem.tags_raw!r} -> {normalized_raw!r}"
            )

            if not args.dry_run:
                problem.tags_raw = normalized_raw
                db.add(problem)

        if args.dry_run:
            print(f"[tags] dry-run complete. problems_changed={changed_count}, used_tags={len(used_tags)}")
            return 0

        if changed_count:
            db.commit()
        else:
            db.rollback()

        print(f"[tags] cleanup complete. problems_changed={changed_count}, used_tags={len(used_tags)}")
        return 0
    finally:
        db.close()


if __name__ == "__main__":
    raise SystemExit(main())
