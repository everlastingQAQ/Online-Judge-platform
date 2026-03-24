from app.core.enums import DifficultyLevel, JudgeStatus
from app.services.problem_service import list_problem_tags, list_problems, list_solved_problem_ids_for_user
from tests.helpers import create_problem, create_submission


def test_list_problems_filters_by_tag_difficulty_and_solved_state(db_session, sample_user) -> None:
    graph_problem = create_problem(
        db_session,
        problem_id=1,
        title="Shortest Path",
        slug="shortest-path",
        difficulty=DifficultyLevel.MEDIUM,
        tags_raw='["graph","dijkstra"]',
    )
    create_problem(
        db_session,
        problem_id=2,
        title="A Plus B",
        slug="a-plus-b",
        difficulty=DifficultyLevel.EASY,
        tags_raw='["implementation"]',
    )
    create_submission(
        db_session,
        submission_id=1,
        user_id=sample_user.id,
        problem_id=graph_problem.id,
        status=JudgeStatus.AC,
    )

    solved_ids = list_solved_problem_ids_for_user(db_session, sample_user.id)
    items, total = list_problems(
        db_session,
        difficulty=DifficultyLevel.MEDIUM,
        tag="graph",
        solved=True,
        solved_problem_ids=solved_ids,
    )

    assert total == 1
    assert [item.slug for item in items] == ["shortest-path"]

    unsolved_items, unsolved_total = list_problems(
        db_session,
        solved=False,
        solved_problem_ids=solved_ids,
    )
    assert unsolved_total == 1
    assert [item.slug for item in unsolved_items] == ["a-plus-b"]


def test_list_problems_paginates_and_lists_all_tags(db_session) -> None:
    create_problem(db_session, problem_id=10, title="P1", slug="p1", tags_raw='["math"]')
    create_problem(db_session, problem_id=11, title="P2", slug="p2", tags_raw='["graph","dp"]')
    create_problem(db_session, problem_id=12, title="P3", slug="p3", tags_raw='["math","greedy"]')

    page_one, total = list_problems(db_session, page=1, page_size=2)
    page_two, _ = list_problems(db_session, page=2, page_size=2)

    assert total == 3
    assert len(page_one) == 2
    assert len(page_two) == 1
    assert list_problem_tags(db_session) == ["dp", "graph", "greedy", "math"]
