#!/usr/bin/env python
"""Export database problems into file-based problem packages."""

from __future__ import annotations

import argparse
import shutil
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db.session import SessionLocal
from app.schemas.problem import ProblemExportItem
from app.services.admin_problem_service import get_admin_problem_by_id, list_admin_problems
from app.services.problem_package_service import choose_problem_package_dirname, export_problem_package


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Batch export all problems into file-based packages.")
    parser.add_argument("output", type=Path, help="Directory used to store exported problem packages.")
    parser.add_argument(
        "--naming",
        choices=("slug", "id", "display_id"),
        default="slug",
        help="How to name each output directory.",
    )
    parser.add_argument("--clean", action="store_true", help="Remove the output directory before exporting.")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    output_root = args.output.resolve()
    if args.clean and output_root.exists():
        shutil.rmtree(output_root)
    output_root.mkdir(parents=True, exist_ok=True)

    db = SessionLocal()
    exported_count = 0
    try:
        for problem in list_admin_problems(db):
            detailed = get_admin_problem_by_id(db, problem.id)
            if detailed is None:
                continue
            export_item = ProblemExportItem.model_validate(detailed)
            directory_name = choose_problem_package_dirname(export_item, args.naming)
            export_problem_package(export_item, output_root, directory_name)
            exported_count += 1
            print(f"[export] wrote {directory_name}")
    finally:
        db.close()

    print(f"[export] done. exported={exported_count} output={output_root}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
