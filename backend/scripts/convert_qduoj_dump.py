#!/usr/bin/env python
"""Convert a legacy QingdaoU OnlineJudge dump to file-based problem packages."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.services.qduoj_dump_service import QDUOJDumpError, export_qduoj_dump_to_packages


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Convert oj_problem.sql plus a test_case directory into problem package directories."
    )
    parser.add_argument("sql_dump", type=Path, help="Path to the legacy oj_problem.sql file.")
    parser.add_argument("test_case_root", type=Path, help="Path to the legacy test_case directory.")
    parser.add_argument("output", type=Path, help="Directory used to store converted packages.")
    parser.add_argument("--clean", action="store_true", help="Remove the output directory before conversion.")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    try:
        written, skipped = export_qduoj_dump_to_packages(
            args.sql_dump,
            args.test_case_root,
            args.output,
            clean=args.clean,
        )
    except QDUOJDumpError as exc:
        print(f"[convert] {exc}", file=sys.stderr)
        return 1

    print(
        f"[convert] done. written={written} skipped={skipped} output={args.output.resolve()}",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
