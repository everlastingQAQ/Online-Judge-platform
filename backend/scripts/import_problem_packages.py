#!/usr/bin/env python
"""Import file-based problem packages into the database."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db.session import SessionLocal
from app.schemas.problem import ProblemCreate, ProblemUpdate
from app.services.admin_problem_service import (
    create_problem_with_test_cases,
    get_problem_by_slug,
    replace_test_cases_for_problem,
    update_problem,
)
from app.services.problem_package_service import ProblemPackageError, discover_problem_package_dirs, load_problem_package


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Batch import problem packages from a directory tree.")
    parser.add_argument("root", type=Path, help="Package root or a directory that recursively contains problem.json files.")
    parser.add_argument("--upsert", action="store_true", help="Update existing problems that share the same slug.")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        package_dirs = discover_problem_package_dirs(args.root)
    except ProblemPackageError as exc:
        print(f"[import] {exc}", file=sys.stderr)
        return 1

    if not package_dirs:
        print(f"[import] No problem.json packages found under {args.root}", file=sys.stderr)
        return 1

    db = SessionLocal()
    created_count = 0
    updated_count = 0
    try:
        for package_dir in package_dirs:
            try:
                item = load_problem_package(package_dir)
            except ProblemPackageError as exc:
                print(f"[import] skip {package_dir}: {exc}", file=sys.stderr)
                continue

            existing = get_problem_by_slug(db, item.slug)
            if existing is None:
                created = create_problem_with_test_cases(
                    db,
                    ProblemCreate(**item.model_dump(exclude={"test_cases"})),
                    item.test_cases,
                )
                created_count += 1
                print(f"[import] created {item.slug} from {package_dir}")
                continue

            if not args.upsert:
                print(f"[import] skip {package_dir}: slug already exists ({item.slug})", file=sys.stderr)
                continue

            update_problem(db, existing, ProblemUpdate(**item.model_dump(exclude={"test_cases"})))
            replace_test_cases_for_problem(db, existing.id, item.test_cases)
            updated_count += 1
            print(f"[import] updated {item.slug} from {package_dir}")

    finally:
        db.close()

    print(f"[import] done. created={created_count} updated={updated_count}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
