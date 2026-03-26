"""Helpers for importing and exporting file-based problem packages."""

from __future__ import annotations

import json
import re
import unicodedata
from io import BytesIO
from html import escape
from pathlib import Path
from typing import Any
from zipfile import ZIP_DEFLATED, ZipFile

from app.core.enums import DifficultyLevel
from app.schemas.problem import ProblemExportItem, ProblemImportItem, TestCaseCreate

PACKAGE_FILE_NAME = "problem.json"
TESTCASE_DIR_NAME = "testcase"


class ProblemPackageError(ValueError):
    """Raised when one file-based problem package is invalid."""


def discover_problem_package_dirs(root: Path) -> list[Path]:
    """Return all package directories under one root."""
    if root.is_file():
        raise ProblemPackageError(f"Expected a directory, got file: {root}")
    if not root.exists():
        raise ProblemPackageError(f"Package root does not exist: {root}")
    if (root / PACKAGE_FILE_NAME).is_file():
        return [root]
    return sorted(path.parent for path in root.rglob(PACKAGE_FILE_NAME))


def load_problem_package(package_dir: Path) -> ProblemImportItem:
    """Parse one problem package directory into the backend import schema."""
    package_dir = package_dir.resolve()
    package_file = package_dir / PACKAGE_FILE_NAME
    if not package_file.is_file():
        raise ProblemPackageError(f"Missing {PACKAGE_FILE_NAME}: {package_dir}")

    try:
        raw_payload = json.loads(package_file.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise ProblemPackageError(f"Invalid JSON in {package_file}: {exc}") from exc

    title = _read_required_string(raw_payload, "title")
    slug = _build_problem_slug(raw_payload, package_dir)
    samples = _read_samples(raw_payload)
    test_cases = _read_test_cases(package_dir, raw_payload, samples)
    sample_input, sample_output = _pick_primary_sample(samples, test_cases)
    description = _merge_description_and_hint(
        _read_statement_block(raw_payload, "description"),
        _read_optional_statement_block(raw_payload.get("hint")),
    )
    input_description = _read_statement_block(raw_payload, "input_description")
    output_description = _read_statement_block(raw_payload, "output_description")

    return ProblemImportItem(
        title=title,
        slug=slug,
        domjudge_problem_id=_read_optional_string(raw_payload, "domjudge_problem_id") or _read_optional_string(raw_payload, "display_id"),
        source=_read_optional_string(raw_payload, "source"),
        description=description,
        input_description=input_description,
        output_description=output_description,
        sample_input=sample_input,
        sample_output=sample_output,
        difficulty=_read_difficulty(raw_payload.get("difficulty")),
        tags=[str(tag).strip() for tag in raw_payload.get("tags", []) if str(tag).strip()],
        time_limit_ms=int(raw_payload.get("time_limit") or 1000),
        memory_limit_mb=int(raw_payload.get("memory_limit") or 128),
        test_cases=test_cases,
    )


def export_problem_package(problem: ProblemExportItem, output_root: Path, directory_name: str) -> Path:
    """Write one exported problem into the file-based package layout."""
    package_dir = output_root / directory_name
    testcase_dir = package_dir / TESTCASE_DIR_NAME
    testcase_dir.mkdir(parents=True, exist_ok=True)

    ordered_test_cases = _get_ordered_test_cases(problem)
    package_payload, testcase_entries = _build_problem_package_payload(problem, ordered_test_cases)
    for entry in testcase_entries:
        input_name = str(entry["input_name"])
        output_name = str(entry["output_name"])
        index = input_name.split(".", 1)[0]
        test_case = ordered_test_cases[int(index) - 1]
        (testcase_dir / input_name).write_text(test_case.input_data, encoding="utf-8")
        (testcase_dir / output_name).write_text(test_case.expected_output, encoding="utf-8")

    package_dir.mkdir(parents=True, exist_ok=True)
    (package_dir / PACKAGE_FILE_NAME).write_text(json.dumps(package_payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return package_dir


def export_problem_packages_zip(problems: list[ProblemExportItem], *, root_name: str = "oj-problem-packages", naming: str = "slug") -> bytes:
    """Build a zip archive for one or more exported problem packages."""
    buffer = BytesIO()
    with ZipFile(buffer, "w", compression=ZIP_DEFLATED) as archive:
        for problem in problems:
            directory_name = choose_problem_package_dirname(problem, naming)
            package_root = Path(root_name) / directory_name
            ordered_test_cases = _get_ordered_test_cases(problem)
            package_payload, testcase_entries = _build_problem_package_payload(problem, ordered_test_cases)
            archive.writestr(str(package_root / PACKAGE_FILE_NAME), f"{json.dumps(package_payload, ensure_ascii=False, indent=2)}\n")
            for entry in testcase_entries:
                input_name = str(entry["input_name"])
                output_name = str(entry["output_name"])
                index = int(input_name.split(".", 1)[0]) - 1
                test_case = ordered_test_cases[index]
                archive.writestr(str(package_root / TESTCASE_DIR_NAME / input_name), test_case.input_data)
                archive.writestr(str(package_root / TESTCASE_DIR_NAME / output_name), test_case.expected_output)
    return buffer.getvalue()


def _get_ordered_test_cases(problem: ProblemExportItem):
    return sorted(problem.test_cases, key=lambda item: item.id)


def _build_problem_package_payload(problem: ProblemExportItem, ordered_test_cases) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    sample_cases = [item for item in ordered_test_cases if item.is_sample]
    samples = [{"input": item.input_data, "output": item.expected_output} for item in sample_cases]
    if not samples and (problem.sample_input or problem.sample_output):
        samples = [{"input": problem.sample_input, "output": problem.sample_output}]

    testcase_entries: list[dict[str, Any]] = []
    for index, _test_case in enumerate(ordered_test_cases, start=1):
        input_name = f"{index}.in"
        output_name = f"{index}.out"
        testcase_entries.append(
            {
                "score": 100,
                "input_name": input_name,
                "output_name": output_name,
            }
        )

    package_payload = {
        "display_id": problem.domjudge_problem_id or problem.slug,
        "slug": problem.slug,
        "domjudge_problem_id": problem.domjudge_problem_id,
        "title": problem.title,
        "description": _serialize_statement_block(problem.description),
        "tags": list(problem.tags),
        "difficulty": problem.difficulty,
        "input_description": _serialize_statement_block(problem.input_description),
        "output_description": _serialize_statement_block(problem.output_description),
        "test_case_score": testcase_entries,
        "hint": {"format": "html", "value": ""},
        "time_limit": problem.time_limit_ms,
        "memory_limit": problem.memory_limit_mb,
        "samples": samples,
        "template": {},
        "spj": None,
        "rule_type": "ACM",
        "source": problem.source or "",
        "answers": [],
    }
    return package_payload, testcase_entries


def choose_problem_package_dirname(problem: ProblemExportItem, naming: str) -> str:
    """Choose one stable output directory name."""
    if naming == "id":
        return str(problem.id)
    if naming == "display_id":
        raw = problem.domjudge_problem_id or problem.slug
        return _slugify_token(raw) or str(problem.id)
    return _slugify_token(problem.slug) or str(problem.id)


def _read_test_cases(package_dir: Path, raw_payload: dict[str, Any], samples: list[dict[str, str]]) -> list[TestCaseCreate]:
    testcase_dir = package_dir / TESTCASE_DIR_NAME
    score_items = raw_payload.get("test_case_score") or []
    normalized_sample_pairs = {
        (_normalize_newlines(item["input"]), _normalize_newlines(item["output"]))
        for item in samples
    }
    test_cases: list[TestCaseCreate] = []

    for index, item in enumerate(score_items, start=1):
        input_name = _read_required_string(item, "input_name")
        output_name = _read_required_string(item, "output_name")
        input_path = testcase_dir / input_name
        output_path = testcase_dir / output_name
        if not input_path.is_file():
            raise ProblemPackageError(f"Missing testcase input file: {input_path}")
        if not output_path.is_file():
            raise ProblemPackageError(f"Missing testcase output file: {output_path}")
        input_data = input_path.read_text(encoding="utf-8")
        expected_output = output_path.read_text(encoding="utf-8")
        pair = (_normalize_newlines(input_data), _normalize_newlines(expected_output))
        test_cases.append(
            TestCaseCreate(
                input_data=input_data,
                expected_output=expected_output,
                is_sample=pair in normalized_sample_pairs,
            )
        )

    if not test_cases:
        raise ProblemPackageError(f"No testcases found in package: {package_dir}")
    return test_cases


def _pick_primary_sample(samples: list[dict[str, str]], test_cases: list[TestCaseCreate]) -> tuple[str, str]:
    if samples:
        return samples[0]["input"], samples[0]["output"]
    sample_case = next((item for item in test_cases if item.is_sample), None)
    if sample_case is not None:
        return sample_case.input_data, sample_case.expected_output
    first_case = test_cases[0]
    return first_case.input_data, first_case.expected_output


def _read_samples(raw_payload: dict[str, Any]) -> list[dict[str, str]]:
    samples: list[dict[str, str]] = []
    for item in raw_payload.get("samples") or []:
        input_value = str(item.get("input") or "")
        output_value = str(item.get("output") or "")
        if not input_value and not output_value:
            continue
        samples.append({"input": input_value, "output": output_value})
    return samples


def _read_difficulty(value: Any) -> DifficultyLevel:
    raw = str(value or DifficultyLevel.EASY.value).strip().lower()
    if raw not in {item.value for item in DifficultyLevel}:
        return DifficultyLevel.EASY
    return DifficultyLevel(raw)


def _merge_description_and_hint(description: str, hint: str | None) -> str:
    if not hint:
        return description
    if _looks_like_html(description) or _looks_like_html(hint):
        return f"{description}<hr /><h3>提示</h3>{hint}"
    return f"{description}\n\n提示：\n{hint}"


def _read_statement_block(raw_payload: dict[str, Any], field: str) -> str:
    value = raw_payload.get(field)
    result = _read_optional_statement_block(value)
    if result is None:
        raise ProblemPackageError(f"Missing statement field: {field}")
    return result


def _read_optional_statement_block(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, dict):
        return str(value.get("value") or "")
    return str(value)


def _serialize_statement_block(text: str) -> dict[str, str]:
    if _looks_like_html(text):
        return {"format": "html", "value": text}
    escaped = escape(text).replace("\n", "<br />")
    return {"format": "html", "value": f"<p>{escaped}</p>"}


def _build_problem_slug(raw_payload: dict[str, Any], package_dir: Path) -> str:
    explicit_slug = _read_optional_string(raw_payload, "slug")
    if explicit_slug:
        return explicit_slug
    for field in ("display_id", "title"):
        candidate = _slugify_token(_read_optional_string(raw_payload, field))
        if candidate:
            return candidate
    fallback = _slugify_token(package_dir.name)
    if fallback:
        return fallback
    raise ProblemPackageError(f"Cannot derive slug for package: {package_dir}")


def _slugify_token(value: str | None) -> str:
    if not value:
        return ""
    normalized = unicodedata.normalize("NFKD", value)
    ascii_only = normalized.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_only.lower()).strip("-")
    return cleaned[:100]


def _read_required_string(raw_payload: dict[str, Any], field: str) -> str:
    value = _read_optional_string(raw_payload, field)
    if value is None or not value.strip():
        raise ProblemPackageError(f"Missing required field: {field}")
    return value.strip()


def _read_optional_string(raw_payload: dict[str, Any], field: str) -> str | None:
    value = raw_payload.get(field)
    if value is None:
        return None
    return str(value)


def _normalize_newlines(value: str) -> str:
    return value.replace("\r\n", "\n").replace("\r", "\n")


def _looks_like_html(value: str) -> bool:
    return bool(re.search(r"<[a-zA-Z/][^>]*>", value))
