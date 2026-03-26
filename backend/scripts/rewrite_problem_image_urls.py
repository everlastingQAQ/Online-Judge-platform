"""Rewrite legacy problem statement image URLs to the local static upload route."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.db.session import SessionLocal
from app.models.problem import Problem

LEGACY_UPLOAD_PATTERN = re.compile(
    r"""(?P<prefix>https?://[^/"']+)?/public/upload/(?P<name>[^"'\s>]+)""",
    re.IGNORECASE,
)


def rewrite_html_upload_urls(content: str, target_prefix: str) -> tuple[str, int]:
    normalized_prefix = "/" + target_prefix.strip("/") if target_prefix.strip("/") else "/public/upload"

    def replacer(match: re.Match[str]) -> str:
        name = match.group("name")
        return f"{normalized_prefix}/{name}"

    rewritten, count = LEGACY_UPLOAD_PATTERN.subn(replacer, content or "")
    return rewritten, count


def main() -> int:
    parser = argparse.ArgumentParser(description="Rewrite legacy /public/upload image URLs in problem statements.")
    parser.add_argument("--target-prefix", default="/public/upload", help="New image URL prefix. Default: /public/upload")
    parser.add_argument("--dry-run", action="store_true", help="Show how many problems would change without committing.")
    args = parser.parse_args()

    updated_problem_count = 0
    updated_reference_count = 0

    with SessionLocal() as db:
        problems = db.query(Problem).all()
        for problem in problems:
            changed = False
            total_replacements = 0
            for field in ("description", "input_description", "output_description"):
                original = getattr(problem, field)
                rewritten, replaced = rewrite_html_upload_urls(original, args.target_prefix)
                if replaced:
                    setattr(problem, field, rewritten)
                    changed = True
                    total_replacements += replaced
            if changed:
                updated_problem_count += 1
                updated_reference_count += total_replacements
                db.add(problem)

        if args.dry_run:
            db.rollback()
            print(f"[dry-run] would update {updated_problem_count} problems, rewrite {updated_reference_count} image references")
            return 0

        db.commit()

    print(f"updated {updated_problem_count} problems, rewrote {updated_reference_count} image references")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
