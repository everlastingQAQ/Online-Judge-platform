"""Convert legacy QingdaoU OnlineJudge dumps into file-based problem packages."""

from __future__ import annotations

import json
import re
import shutil
import unicodedata
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterator

from app.services.problem_package_service import PACKAGE_FILE_NAME, TESTCASE_DIR_NAME


class QDUOJDumpError(ValueError):
    """Raised when a legacy dump cannot be parsed or converted."""


@dataclass(slots=True)
class LegacyProblem:
    """Subset of legacy problem fields required for package export."""

    id: int
    title: str
    description: str
    input_description: str
    output_description: str
    samples: list[dict[str, str]]
    test_case_id: str
    test_case_score: list[dict[str, Any]]
    hint: str | None
    time_limit: int
    memory_limit: int
    difficulty: str
    source: str | None
    display_id: str


_PG_ESCAPE_MAP = {
    "b": "\b",
    "f": "\f",
    "n": "\n",
    "r": "\r",
    "t": "\t",
    "v": "\v",
    "\\": "\\",
}


def export_qduoj_dump_to_packages(sql_dump: Path, test_case_root: Path, output_root: Path, *, clean: bool = False) -> tuple[int, int]:
    """Convert a legacy SQL dump plus testcase directory into package directories."""
    dump_path = sql_dump.resolve()
    testcase_root = test_case_root.resolve()
    output_dir = output_root.resolve()

    if not dump_path.is_file():
        raise QDUOJDumpError(f"SQL dump not found: {dump_path}")
    if not testcase_root.is_dir():
        raise QDUOJDumpError(f"Testcase root not found: {testcase_root}")

    if clean and output_dir.exists():
        shutil.rmtree(output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    problems, tags_by_problem = load_qduoj_dump(dump_path)
    written = 0
    skipped = 0
    used_slugs: set[str] = set()

    for problem in problems:
        try:
            export_legacy_problem_package(
                problem,
                testcase_root,
                output_dir,
                tags=tags_by_problem.get(problem.id, []),
                used_slugs=used_slugs,
            )
        except QDUOJDumpError:
            skipped += 1
            continue
        written += 1

    return written, skipped


def export_legacy_problem_package(
    problem: LegacyProblem,
    test_case_root: Path,
    output_root: Path,
    *,
    tags: list[str],
    used_slugs: set[str] | None = None,
) -> Path:
    """Write one legacy problem to the package layout expected by the new backend."""
    slug = _build_unique_slug(problem, used_slugs or set())
    package_dir = output_root / slug
    testcase_dir = package_dir / TESTCASE_DIR_NAME
    testcase_dir.mkdir(parents=True, exist_ok=True)

    source_testcase_dir = test_case_root / problem.test_case_id
    if not source_testcase_dir.is_dir():
        raise QDUOJDumpError(f"Missing testcase directory for problem {problem.id}: {source_testcase_dir}")

    test_case_entries = _resolve_test_case_entries(problem, source_testcase_dir)
    if not test_case_entries:
        raise QDUOJDumpError(f"No testcases found for problem {problem.id}: {source_testcase_dir}")

    for item in test_case_entries:
        input_name = str(item["input_name"])
        output_name = str(item["output_name"])
        input_path = source_testcase_dir / input_name
        output_path = source_testcase_dir / output_name
        if not input_path.is_file():
            raise QDUOJDumpError(f"Missing testcase input for problem {problem.id}: {input_path}")
        if not output_path.is_file():
            raise QDUOJDumpError(f"Missing testcase output for problem {problem.id}: {output_path}")
        shutil.copyfile(input_path, testcase_dir / input_name)
        shutil.copyfile(output_path, testcase_dir / output_name)

    package_payload = {
        "display_id": problem.display_id or str(problem.id),
        "slug": slug,
        "domjudge_problem_id": problem.display_id or str(problem.id),
        "title": problem.title,
        "description": {"format": "html", "value": problem.description},
        "input_description": {"format": "html", "value": problem.input_description},
        "output_description": {"format": "html", "value": problem.output_description},
        "hint": {"format": "html", "value": problem.hint or ""},
        "samples": list(problem.samples),
        "test_case_score": test_case_entries,
        "time_limit": int(problem.time_limit),
        "memory_limit": int(problem.memory_limit),
        "difficulty": _normalize_difficulty(problem.difficulty),
        "tags": list(tags),
        "template": {},
        "spj": None,
        "rule_type": "ACM",
        "source": problem.source or "",
        "answers": [],
    }
    (package_dir / PACKAGE_FILE_NAME).write_text(
        json.dumps(package_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return package_dir


def load_qduoj_dump(sql_dump: Path) -> tuple[list[LegacyProblem], dict[int, list[str]]]:
    """Load legacy problems and tag relationships from a PostgreSQL dump."""
    problem_rows = list(_iter_copy_rows(sql_dump, "problem"))
    tag_rows = list(_iter_copy_rows(sql_dump, "problem_tag"))
    link_rows = list(_iter_copy_rows(sql_dump, "problem_tags"))

    tag_by_id = {int(row["id"]): str(row["name"]) for row in tag_rows}
    tags_by_problem: dict[int, list[str]] = {}
    for row in link_rows:
        problem_id = int(row["problem_id"])
        tag_name = tag_by_id.get(int(row["problemtag_id"]))
        if not tag_name:
            continue
        tags_by_problem.setdefault(problem_id, []).append(tag_name)

    problems = [
        LegacyProblem(
            id=int(row["id"]),
            title=str(row["title"]),
            description=str(row["description"]),
            input_description=str(row["input_description"]),
            output_description=str(row["output_description"]),
            samples=_load_json_field(row.get("samples"), default=[]),
            test_case_id=str(row["test_case_id"]),
            test_case_score=_load_json_field(row.get("test_case_score"), default=[]),
            hint=None if row.get("hint") is None else str(row["hint"]),
            time_limit=int(row["time_limit"]),
            memory_limit=int(row["memory_limit"]),
            difficulty=str(row.get("difficulty") or ""),
            source=None if row.get("source") is None else str(row["source"]),
            display_id=str(row.get("_id") or row["id"]),
        )
        for row in problem_rows
    ]
    return problems, tags_by_problem


def _iter_copy_rows(sql_dump: Path, table_name: str) -> Iterator[dict[str, str | None]]:
    header_prefix = f"COPY public.{table_name} ("
    columns: list[str] | None = None
    inside_section = False

    with sql_dump.open("r", encoding="utf-8") as handle:
        for raw_line in handle:
            line = raw_line.rstrip("\n")
            if not inside_section:
                if line.startswith(header_prefix) and line.endswith("FROM stdin;"):
                    column_blob = line[len(header_prefix) : line.index(") FROM stdin;")]
                    columns = [item.strip() for item in column_blob.split(",")]
                    inside_section = True
                continue

            if line == r"\.":
                return

            if columns is None:
                raise QDUOJDumpError(f"Malformed COPY header for table {table_name}")
            raw_values = _split_pg_copy_line(line)
            if len(raw_values) != len(columns):
                raise QDUOJDumpError(
                    f"Unexpected column count for table {table_name}: expected {len(columns)}, got {len(raw_values)}"
                )
            yield dict(zip(columns, raw_values, strict=True))


def _split_pg_copy_line(line: str) -> list[str | None]:
    raw_fields: list[str] = []
    field_chars: list[str] = []
    index = 0
    while index < len(line):
        char = line[index]
        if char == "\t":
            raw_fields.append("".join(field_chars))
            field_chars = []
            index += 1
            continue
        if char == "\\" and index + 1 < len(line):
            field_chars.append(char)
            field_chars.append(line[index + 1])
            index += 2
            continue
        field_chars.append(char)
        index += 1
    raw_fields.append("".join(field_chars))
    return [_decode_pg_copy_field(item) for item in raw_fields]


def _decode_pg_copy_field(value: str) -> str | None:
    if value == r"\N":
        return None
    chars: list[str] = []
    index = 0
    while index < len(value):
        char = value[index]
        if char != "\\":
            chars.append(char)
            index += 1
            continue
        index += 1
        if index >= len(value):
            chars.append("\\")
            break
        escaped = value[index]
        if escaped in _PG_ESCAPE_MAP:
            chars.append(_PG_ESCAPE_MAP[escaped])
            index += 1
            continue
        if escaped.isdigit():
            octal = escaped
            index += 1
            for _ in range(2):
                if index < len(value) and value[index].isdigit():
                    octal += value[index]
                    index += 1
                else:
                    break
            chars.append(chr(int(octal, 8)))
            continue
        chars.append(escaped)
        index += 1
    return "".join(chars)


def _load_json_field(value: str | None, *, default: Any) -> Any:
    if value is None or value == "":
        return default
    return json.loads(value)


def _resolve_test_case_entries(problem: LegacyProblem, source_testcase_dir: Path) -> list[dict[str, Any]]:
    info_path = source_testcase_dir / "info"
    if info_path.is_file():
        info_payload = json.loads(info_path.read_text(encoding="utf-8"))
        info_cases = info_payload.get("test_cases") or {}
        ordered_cases = [
            _normalize_info_case_entry(key, info_cases[key])
            for key in sorted(info_cases, key=_sort_case_key)
        ]
        if ordered_cases:
            score_by_pair = {
                (str(item.get("input_name")), str(item.get("output_name"))): item
                for item in problem.test_case_score
            }
            return [
                {
                    "score": int(score_by_pair.get((str(case["input_name"]), str(case["output_name"])), {}).get("score", 100)),
                    "input_name": str(case["input_name"]),
                    "output_name": str(case["output_name"]),
                }
                for case in ordered_cases
            ]

    if problem.test_case_score:
        return [
            {
                "score": int(item.get("score") or 100),
                "input_name": str(item["input_name"]),
                "output_name": str(item["output_name"]),
            }
            for item in problem.test_case_score
        ]

    input_files = sorted(source_testcase_dir.glob("*.in"), key=lambda path: _sort_case_key(path.stem))
    entries: list[dict[str, Any]] = []
    for input_path in input_files:
        output_path = source_testcase_dir / f"{input_path.stem}.out"
        if not output_path.is_file():
            continue
        entries.append(
            {
                "score": 100,
                "input_name": input_path.name,
                "output_name": output_path.name,
            }
        )
    return entries


def _normalize_info_case_entry(case_key: str, case_payload: Any) -> dict[str, str]:
    if not isinstance(case_payload, dict):
        return {
            "input_name": f"{case_key}.in",
            "output_name": f"{case_key}.out",
        }
    input_name = str(case_payload.get("input_name") or f"{case_key}.in")
    output_name = str(case_payload.get("output_name") or f"{case_key}.out")
    return {
        "input_name": input_name,
        "output_name": output_name,
    }


def _normalize_difficulty(value: str) -> str:
    raw = value.strip().lower()
    if raw in {"high", "hard"}:
        return "hard"
    if raw in {"mid", "medium"}:
        return "medium"
    return "easy"


def _build_unique_slug(problem: LegacyProblem, used_slugs: set[str]) -> str:
    candidates = [
        _slugify_token(problem.display_id),
        _slugify_token(problem.title),
        f"problem-{problem.id}",
    ]
    for candidate in candidates:
        if candidate and candidate not in used_slugs:
            used_slugs.add(candidate)
            return candidate
    base = f"problem-{problem.id}"
    suffix = 2
    candidate = base
    while candidate in used_slugs:
        candidate = f"{base}-{suffix}"
        suffix += 1
    used_slugs.add(candidate)
    return candidate


def _slugify_token(value: str | None) -> str:
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKD", value)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_only.lower()).strip("-")
    return cleaned[:100]


def _sort_case_key(value: str) -> tuple[int, str]:
    try:
        return int(value), value
    except ValueError:
        return 10**9, value
