from __future__ import annotations

import json

from app.services.qduoj_dump_service import _split_pg_copy_line, export_qduoj_dump_to_packages


def test_split_pg_copy_line_decodes_escaped_fields() -> None:
    fields = _split_pg_copy_line(r'1\tTitle\tLine 1\nLine 2\t\\N\t{"a":"b\\n"}')

    assert fields == [
        "1",
        "Title",
        "Line 1\nLine 2",
        None,
        '{"a":"b\\n"}',
    ]


def test_export_qduoj_dump_to_packages_writes_expected_layout(tmp_path) -> None:
    sql_dump = tmp_path / "oj_problem.sql"
    sql_dump.write_text(
        "\n".join(
            [
                "COPY public.problem (id, title, description, input_description, output_description, samples, test_case_id, test_case_score, hint, languages, template, create_time, last_update_time, time_limit, memory_limit, spj, spj_language, spj_code, spj_version, rule_type, visible, difficulty, source, submission_number, accepted_number, created_by_id, _id, statistic_info, total_score, contest_id, is_public, spj_compile_ok, io_mode, share_submission) FROM stdin;",
                r'1\tA + B\t<p>desc</p>\t<p>input</p>\t<p>output</p>\t[{"input":"1 2\\n","output":"3\\n"}]\tabc123\t[{"score":100,"input_name":"1.in","output_name":"1.out"}]\t<p>hint</p>\t[]\t{}\t2024-01-01 00:00:00+00\t\N\t1000\t128\tf\t\N\t\N\t\N\tACM\tt\tMid\tLegacy Source\t0\t0\t1\t1000\t{}\t0\t\N\tt\tf\t{"io_mode":"Standard IO"}\tf',
                r"\.",
                "COPY public.problem_tag (id, name) FROM stdin;",
                r"7\tmath",
                r"\.",
                "COPY public.problem_tags (id, problem_id, problemtag_id) FROM stdin;",
                r"1\t1\t7",
                r"\.",
                "",
            ]
        ),
        encoding="utf-8",
    )

    testcase_root = tmp_path / "test_case"
    source_dir = testcase_root / "abc123"
    source_dir.mkdir(parents=True)
    (source_dir / "1.in").write_text("1 2\n", encoding="utf-8")
    (source_dir / "1.out").write_text("3\n", encoding="utf-8")
    (source_dir / "info").write_text(
        json.dumps(
            {
                "spj": False,
                "test_cases": {
                    "1": {
                        "input_name": "1.in",
                        "output_name": "1.out",
                    }
                },
            }
        ),
        encoding="utf-8",
    )

    output_root = tmp_path / "packages"
    written, skipped = export_qduoj_dump_to_packages(sql_dump, testcase_root, output_root)

    assert (written, skipped) == (1, 0)
    package_dir = output_root / "1000"
    assert (package_dir / "testcase" / "1.in").read_text(encoding="utf-8") == "1 2\n"

    payload = json.loads((package_dir / "problem.json").read_text(encoding="utf-8"))
    assert payload["display_id"] == "1000"
    assert payload["difficulty"] == "medium"
    assert payload["tags"] == ["math"]
    assert payload["samples"][0]["output"] == "3\n"
