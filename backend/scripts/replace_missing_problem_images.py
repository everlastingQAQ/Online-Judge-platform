"""Replace broken problem statement images with a visible placeholder."""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.problem import Problem

IMG_TAG_PATTERN = re.compile(r"""<img\b[^>]*src=["'](?P<src>[^"']+)["'][^>]*>""", re.IGNORECASE)


def build_missing_image_placeholder(src: str) -> str:
    filename = src.rsplit("/", 1)[-1].split("?", 1)[0].strip() or "unknown"
    return (
        '<span class="problem-image-missing" '
        'style="display:inline-block;padding:6px 10px;border:1px dashed #f59e0b;'
        'border-radius:10px;background:rgba(245,158,11,.08);color:#b45309;font-size:14px;">'
        f"图片缺失：{filename}"
        "</span>"
    )


def replace_missing_images(content: str, upload_root: Path, url_prefix: str) -> tuple[str, int]:
    normalized_prefix = "/" + url_prefix.strip("/")
    replaced = 0

    def repl(match: re.Match[str]) -> str:
        nonlocal replaced
        src = match.group("src").strip()
        if normalized_prefix not in src:
            return match.group(0)
        filename = src.rsplit(normalized_prefix, 1)[1].lstrip("/").split("?", 1)[0].strip()
        if not filename:
            return match.group(0)
        if (upload_root / filename).is_file():
            return match.group(0)
        replaced += 1
        return build_missing_image_placeholder(src)

    return IMG_TAG_PATTERN.sub(repl, content or ""), replaced


def main() -> int:
    parser = argparse.ArgumentParser(description="Replace missing problem images with a visible placeholder.")
    parser.add_argument("--dry-run", action="store_true", help="Preview how many replacements would be made.")
    args = parser.parse_args()

    if not settings.public_upload_dir:
        raise SystemExit("PUBLIC_UPLOAD_DIR is not configured")

    upload_root = Path(settings.public_upload_dir)
    url_prefix = settings.public_upload_url_prefix or "/public/upload"
    updated_problem_count = 0
    replaced_image_count = 0

    with SessionLocal() as db:
        problems = db.query(Problem).all()
        for problem in problems:
            changed = False
            problem_replacements = 0
            for field in ("description", "input_description", "output_description"):
                content = getattr(problem, field) or ""
                rewritten, replaced = replace_missing_images(content, upload_root, url_prefix)
                if replaced:
                    setattr(problem, field, rewritten)
                    changed = True
                    problem_replacements += replaced
            if changed:
                updated_problem_count += 1
                replaced_image_count += problem_replacements
                db.add(problem)

        if args.dry_run:
            db.rollback()
            print(f"[dry-run] would update {updated_problem_count} problems, replace {replaced_image_count} missing images")
            return 0

        db.commit()

    print(f"updated {updated_problem_count} problems, replaced {replaced_image_count} missing images")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
