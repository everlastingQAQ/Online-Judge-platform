from __future__ import annotations

from scripts.seed_demo_data import should_seed_demo_problems
from tests.helpers import create_problem


def test_should_seed_demo_problems_when_database_is_empty(db_session, monkeypatch) -> None:
    monkeypatch.delenv("SEED_DEMO_DATA", raising=False)

    assert should_seed_demo_problems(db_session, ["a-plus-b", "maximum-of-three"]) is True


def test_should_not_seed_demo_problems_when_non_demo_problems_exist(db_session, monkeypatch) -> None:
    monkeypatch.delenv("SEED_DEMO_DATA", raising=False)
    create_problem(db_session, problem_id=1, title="Imported", slug="imported-problem")

    assert should_seed_demo_problems(db_session, ["a-plus-b", "maximum-of-three"]) is False


def test_should_seed_demo_problems_when_demo_already_exists(db_session, monkeypatch) -> None:
    monkeypatch.delenv("SEED_DEMO_DATA", raising=False)
    create_problem(db_session, problem_id=1, title="Maximum of Three", slug="maximum-of-three")

    assert should_seed_demo_problems(db_session, ["a-plus-b", "maximum-of-three"]) is True
