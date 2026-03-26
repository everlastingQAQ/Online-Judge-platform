from __future__ import annotations

import json
from io import BytesIO
from zipfile import ZipFile
from datetime import datetime, timezone

from app.services.problem_package_service import (
    choose_problem_package_dirname,
    discover_problem_package_dirs,
    export_problem_packages_zip,
    export_problem_package,
    load_problem_package,
)
from app.schemas.problem import ProblemExportItem


def test_load_problem_package_reads_problem_json_and_testcases(tmp_path) -> None:
    package_dir = tmp_path / "CNB25M"
    testcase_dir = package_dir / "testcase"
    testcase_dir.mkdir(parents=True)
    (testcase_dir / "1.in").write_text("1 2\n", encoding="utf-8")
    (testcase_dir / "1.out").write_text("3\n", encoding="utf-8")
    (testcase_dir / "2.in").write_text("4 5\n", encoding="utf-8")
    (testcase_dir / "2.out").write_text("9\n", encoding="utf-8")
    (package_dir / "problem.json").write_text(
        json.dumps(
            {
                "display_id": "CNB25M",
                "title": "Sample Problem",
                "description": {"format": "html", "value": "<p>desc</p>"},
                "input_description": {"format": "html", "value": "<p>input</p>"},
                "output_description": {"format": "html", "value": "<p>output</p>"},
                "hint": {"format": "html", "value": "<p>hint</p>"},
                "samples": [{"input": "1 2\n", "output": "3\n"}],
                "test_case_score": [
                    {"score": 100, "input_name": "1.in", "output_name": "1.out"},
                    {"score": 100, "input_name": "2.in", "output_name": "2.out"},
                ],
                "time_limit": 2000,
                "memory_limit": 256,
                "tags": ["math"],
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    loaded = load_problem_package(package_dir)

    assert loaded.slug == "cnb25m"
    assert loaded.domjudge_problem_id == "CNB25M"
    assert loaded.sample_input == "1 2\n"
    assert loaded.sample_output == "3\n"
    assert loaded.time_limit_ms == 2000
    assert loaded.memory_limit_mb == 256
    assert len(loaded.test_cases) == 2
    assert loaded.test_cases[0].is_sample is True
    assert "<h3>提示</h3>" in loaded.description


def test_export_problem_package_writes_directory_layout(tmp_path) -> None:
    payload = ProblemExportItem(
        id=9,
        public_id="A",
        title="A + B Problem",
        slug="a-plus-b",
        domjudge_problem_id="A",
        description="给定两个整数 a 和 b，输出它们的和。",
        input_description="输入两个整数。",
        output_description="输出一个整数。",
        sample_input="1 2\n",
        sample_output="3\n",
        difficulty="easy",
        tags=["demo"],
        time_limit_ms=1000,
        memory_limit_mb=128,
        created_at=datetime.now(timezone.utc),
        test_cases=[
            {"id": 1, "problem_id": 9, "input_data": "1 2\n", "expected_output": "3\n", "is_sample": True},
            {"id": 2, "problem_id": 9, "input_data": "100 250\n", "expected_output": "350\n", "is_sample": False},
        ],
    )

    written_dir = export_problem_package(payload, tmp_path, choose_problem_package_dirname(payload, "slug"))

    assert written_dir == tmp_path / "a-plus-b"
    assert (written_dir / "problem.json").is_file()
    assert (written_dir / "testcase" / "1.in").read_text(encoding="utf-8") == "1 2\n"
    assert (written_dir / "testcase" / "2.out").read_text(encoding="utf-8") == "350\n"

    exported_json = json.loads((written_dir / "problem.json").read_text(encoding="utf-8"))
    assert exported_json["slug"] == "a-plus-b"
    assert exported_json["display_id"] == "A"
    assert len(exported_json["test_case_score"]) == 2
    assert exported_json["samples"][0]["output"] == "3\n"


def test_discover_problem_package_dirs_finds_nested_packages(tmp_path) -> None:
    first = tmp_path / "set-a" / "1"
    second = tmp_path / "set-b" / "2"
    first.mkdir(parents=True)
    second.mkdir(parents=True)
    (first / "problem.json").write_text("{}", encoding="utf-8")
    (second / "problem.json").write_text("{}", encoding="utf-8")

    discovered = discover_problem_package_dirs(tmp_path)

    assert discovered == [first, second]


def test_export_problem_packages_zip_writes_expected_archive_layout() -> None:
    payload = ProblemExportItem(
        id=10,
        public_id="MAX3",
        title="Maximum of Three",
        slug="maximum-of-three",
        domjudge_problem_id="MAX3",
        description="desc",
        input_description="input",
        output_description="output",
        sample_input="1 2 3\n",
        sample_output="3\n",
        difficulty="easy",
        tags=["demo"],
        time_limit_ms=1000,
        memory_limit_mb=128,
        created_at=datetime.now(timezone.utc),
        test_cases=[
            {"id": 1, "problem_id": 10, "input_data": "1 2 3\n", "expected_output": "3\n", "is_sample": True},
            {"id": 2, "problem_id": 10, "input_data": "9 5 7\n", "expected_output": "9\n", "is_sample": False},
        ],
    )

    archive_bytes = export_problem_packages_zip([payload], root_name="oj-problem-packages", naming="slug")

    with ZipFile(BytesIO(archive_bytes)) as archive:
        names = sorted(archive.namelist())
        assert "oj-problem-packages/maximum-of-three/problem.json" in names
        assert "oj-problem-packages/maximum-of-three/testcase/1.in" in names
        assert "oj-problem-packages/maximum-of-three/testcase/2.out" in names
        exported_json = json.loads(archive.read("oj-problem-packages/maximum-of-three/problem.json").decode("utf-8"))
        assert exported_json["slug"] == "maximum-of-three"
        assert exported_json["display_id"] == "MAX3"
